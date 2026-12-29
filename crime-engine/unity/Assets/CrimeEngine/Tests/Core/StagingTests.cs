using System.Linq;
using CrimeEngine.Core.Staging;
using NUnit.Framework;

namespace CrimeEngine.Core.Tests
{
    public sealed class StagingTests
    {
        [TestCase(8.0)]
        [TestCase(20.0)]
        [TestCase(30.0)]
        public void TheResolutionSettlesWhereTheFrameRateHolds(double costAtFullResolution)
        {
            var controller = new ResolutionController(45, 100);
            double time = 0;
            double Cost() => 2 + costAtFullResolution * controller.Percentage * controller.Percentage / 10000;
            for (int i = 0; i < 1200; i++)
            {
                controller.Update(Cost(), 60, 1 / 60.0);
            }

            double settled = controller.Percentage;
            time = Cost();
            for (int i = 0; i < 300; i++)
            {
                controller.Update(Cost(), 60, 1 / 60.0);
                Assert.That(controller.Percentage, Is.EqualTo(settled).Within(3), "the picture must not pump");
            }

            Assert.That(time, Is.LessThan(1000.0 / 60));
            Assert.That(settled, costAtFullResolution < 12 ? Is.EqualTo(100).Within(0.01) : Is.GreaterThan(45));
        }

        [Test]
        public void ASpikeIsAnsweredWithinAFewFrames()
        {
            var controller = new ResolutionController(50, 100);
            for (int i = 0; i < 6; i++)
            {
                controller.Update(40, 60, 1 / 40.0);
            }

            Assert.That(controller.Percentage, Is.LessThan(70));
        }

        [Test]
        public void MissingMeasurementsChangeNothing()
        {
            var controller = new ResolutionController(50, 100);
            Assert.That(controller.Update(0, 60, 0.016), Is.EqualTo(100));
        }

        [Test]
        public void LipsCloseOnBaAndOpenOnAlif()
        {
            SpeechTrack track = SpeechTrack.FromTiming(new[] { "ب", "ا", "ب" }, new[] { 0f, 0.2f, 0.5f }, new[] { 0.2f, 0.5f, 0.7f });
            Assert.That(Strongest(track, 0.05f), Is.EqualTo(MouthShape.Closed));
            Assert.That(Strongest(track, 0.35f), Is.EqualTo(MouthShape.Open));
            Assert.That(Strongest(track, 0.62f), Is.EqualTo(MouthShape.Closed));
            Assert.That(track.Duration, Is.EqualTo(0.7f));
        }

        [Test]
        public void WeightsStayInRangeAndEndAtRest()
        {
            SpeechTrack track = SpeechTrack.FromText("لم أكن هناك، كنت في البيت عند 9:40.", 1f);
            Assert.That(track.Duration, Is.InRange(1.8f, 5f));
            for (float t = 0; t < track.Duration + 0.5f; t += 0.01f)
            {
                var weights = new float[11];
                track.Sample(t, weights);
                Assert.That(weights.Min(), Is.GreaterThanOrEqualTo(0f));
                Assert.That(weights.Sum(), Is.LessThanOrEqualTo(1.001f));
            }

            var last = new float[11];
            track.Sample(track.Duration + 0.2f, last);
            Assert.That(last.Sum(), Is.Zero);
        }

        private static MouthShape Strongest(SpeechTrack track, float time)
        {
            var weights = new float[11];
            track.Sample(time, weights);
            return (MouthShape)System.Array.IndexOf(weights, weights.Max());
        }
    }
}
