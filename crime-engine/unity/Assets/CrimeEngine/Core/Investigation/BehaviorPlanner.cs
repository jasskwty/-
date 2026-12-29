using System;
using System.Collections.Generic;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>
    /// Turns a state of mind into a performance. Lies tend to leak and truth tends to look steady, but nervous people
    /// fidget and practised liars hold still, so a face is a lead and never proof.
    /// </summary>
    internal static class BehaviorPlanner
    {
        public static Performance Plan(Character person, MindState mind, bool isLie, double weight, EmotionKind emotion, DeterministicRandom random)
        {
            Personality p = person.Personality;
            double stress = mind.Stress / 100.0;
            double exposure = isLie ? weight * 0.75 + stress * 0.55 - p.Guile * 0.4 - p.Composure * 0.15 : stress * 0.4 - p.Composure * 0.15;
            double leak = Clamp01(isLie ? Math.Max(0.12, exposure) : Math.Max(0.04, exposure));
            double show = 0.55 + p.Expressiveness * 0.45;

            var performance = new Performance
            {
                Emotion = emotion,
                EmotionIntensity = (float)Clamp01((0.25 + stress * 0.65) * show),
                GazeAversion = (float)Clamp01(0.12 + leak * 0.55 + stress * 0.15 + random.Range(-0.05, 0.08)),
                BlinksPerMinute = (float)(14 + stress * 16 + leak * 10 + random.Range(-3.0, 3.0)),
                Sweat = (float)Clamp01((stress - 0.35) * 1.45),
                Tremor = (float)Clamp01((stress - 0.55) * 1.6 * show),
                Tone = Tone(p, mind, emotion)
            };

            bool rehearsed = isLie && p.Guile > 0.72 && stress < 0.6 && random.Chance(0.55);
            if (rehearsed)
            {
                // The over-prepared liar: eyes that never leave the detective and a face that forgets to move.
                performance.GazeAversion = 0.03f;
                performance.BlinksPerMinute = 6f;
                performance.Cues.Add(Cue(MicroExpressionKind.Freeze, person, random, 0.55));
                return performance;
            }

            int cues = 0;
            while (cues < 3 && random.Chance(Clamp01(leak * 1.15 - cues * 0.25)))
            {
                cues++;
            }

            if (cues == 0 && random.Chance(0.16 + stress * 0.2))
            {
                cues = 1;
            }

            List<MicroExpressionKind> repertoire = Repertoire(p, emotion);
            random.Shuffle(repertoire);
            for (int i = 0; i < cues && i < repertoire.Count; i++)
            {
                performance.Cues.Add(Cue(repertoire[i], person, random, Clamp01((0.35 + leak * 0.6) * show)));
            }

            performance.Cues.Sort((a, b) => a.At.CompareTo(b.At));
            return performance;
        }

        public static string Caption(MicroExpressionKind kind, Character person)
        {
            switch (kind)
            {
                case MicroExpressionKind.GazeAway: return person.G("أبعد نظره لحظة", "أبعدت نظرها لحظة");
                case MicroExpressionKind.BlinkBurst: return person.G("رمش مرات متتالية", "رمشت مرات متتالية");
                case MicroExpressionKind.LipPress: return person.G("ضمّ شفتيه بشدة", "ضمّت شفتيها بشدة");
                case MicroExpressionKind.BrowRaise: return person.G("ارتفع حاجباه ثم عادا", "ارتفع حاجباها ثم عادا");
                case MicroExpressionKind.BrowFurrow: return person.G("قطّب جبينه", "قطّبت جبينها");
                case MicroExpressionKind.NostrilFlare: return person.G("اتسعت فتحتا أنفه", "اتسعت فتحتا أنفها");
                case MicroExpressionKind.Swallow: return person.G("ابتلع ريقه", "ابتلعت ريقها");
                case MicroExpressionKind.SelfTouch: return person.G("مرّر يده على رقبته", "مرّرت يدها على رقبتها");
                case MicroExpressionKind.Smirk: return person.G("ارتفع طرف فمه لحظة", "ارتفع طرف فمها لحظة");
                case MicroExpressionKind.Freeze: return person.G("ثبت في مكانه ولم يرمش", "ثبتت في مكانها ولم ترمش");
                case MicroExpressionKind.Exhale: return person.G("أطلق زفرة طويلة", "أطلقت زفرة طويلة");
                default: throw new ArgumentOutOfRangeException(nameof(kind));
            }
        }

        private static List<MicroExpressionKind> Repertoire(Personality p, EmotionKind emotion)
        {
            var list = new List<MicroExpressionKind> { MicroExpressionKind.GazeAway, MicroExpressionKind.BlinkBurst, MicroExpressionKind.LipPress };
            if (p.Aggression > 0.5 || emotion == EmotionKind.Anger)
            {
                list.Add(MicroExpressionKind.NostrilFlare);
                list.Add(MicroExpressionKind.BrowFurrow);
            }
            else
            {
                list.Add(MicroExpressionKind.Swallow);
                list.Add(MicroExpressionKind.SelfTouch);
            }

            if (p.Guile > 0.6)
            {
                list.Add(MicroExpressionKind.Smirk);
            }

            if (emotion == EmotionKind.Fear || emotion == EmotionKind.Surprise)
            {
                list.Add(MicroExpressionKind.BrowRaise);
            }

            if (emotion == EmotionKind.Sadness || emotion == EmotionKind.Relief)
            {
                list.Add(MicroExpressionKind.Exhale);
            }

            return list;
        }

        private static FacialCue Cue(MicroExpressionKind kind, Character person, DeterministicRandom random, double intensity)
        {
            bool sustained = kind == MicroExpressionKind.Freeze || kind == MicroExpressionKind.SelfTouch || kind == MicroExpressionKind.Exhale;
            return new FacialCue
            {
                Kind = kind,
                At = (float)random.Range(0.08, 0.9),
                Duration = (float)(sustained ? random.Range(1.0, 1.8) : random.Range(0.18, 0.5)),
                Intensity = (float)Clamp01(intensity),
                Caption = Caption(kind, person)
            };
        }

        private static VoiceTone Tone(Personality p, MindState mind, EmotionKind emotion)
        {
            if (mind.Composure < 18 || mind.Stress > 90)
            {
                return VoiceTone.Breaking;
            }

            if (emotion == EmotionKind.Anger || mind.Hostility > 70)
            {
                return VoiceTone.Angry;
            }

            if (mind.Stress > 48)
            {
                return VoiceTone.Tense;
            }

            return p.Warmth < 0.32 && p.Composure > 0.6 ? VoiceTone.Cold : VoiceTone.Calm;
        }

        private static double Clamp01(double value)
        {
            return value < 0 ? 0 : value > 1 ? 1 : value;
        }
    }
}
