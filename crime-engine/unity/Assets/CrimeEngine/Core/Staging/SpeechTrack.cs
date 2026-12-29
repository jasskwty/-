using System;
using System.Collections.Generic;
using CrimeEngine.Core.Text;

namespace CrimeEngine.Core.Staging
{
    /// <summary>Mouth shapes that can be told apart on a face.</summary>
    public enum MouthShape
    {
        Rest,

        /// <summary>ب م</summary>
        Closed,

        /// <summary>ف</summary>
        LipOnTeeth,

        /// <summary>ث ذ ظ</summary>
        TongueBetweenTeeth,

        /// <summary>ت د ط ض ل ن ر</summary>
        TongueUp,

        /// <summary>س ز ص</summary>
        Hiss,

        /// <summary>ش ج</summary>
        Pout,

        /// <summary>ك ق غ خ</summary>
        Back,

        /// <summary>ا ع ح ه</summary>
        Open,

        /// <summary>ي and the short i</summary>
        Wide,

        /// <summary>و and the short u</summary>
        Round
    }

    /// <summary>Turns spoken Arabic into mouth movement, from the timing of a voice or from an estimate.</summary>
    public sealed class SpeechTrack
    {
        /// <summary>How long a shape is felt before and after its own time, in seconds.</summary>
        private const float Blend = 0.07f;

        private const float SecondsPerLetter = 0.068f;
        private const float SecondsPerSpace = 0.045f;
        private const float SecondsPerComma = 0.22f;
        private const float SecondsPerStop = 0.42f;

        private readonly List<Key> _keys = new List<Key>();

        private SpeechTrack()
        {
        }

        /// <summary>Length in seconds.</summary>
        public float Duration { get; private set; }

        /// <summary>Uses the moment each letter is heard.</summary>
        public static SpeechTrack FromTiming(IReadOnlyList<string> characters, IReadOnlyList<float> starts, IReadOnlyList<float> ends)
        {
            var track = new SpeechTrack();
            int count = Math.Min(characters.Count, Math.Min(starts.Count, ends.Count));
            for (int i = 0; i < count; i++)
            {
                char letter = characters[i].Length > 0 ? characters[i][0] : ' ';
                char next = i + 1 < count && characters[i + 1].Length > 0 ? characters[i + 1][0] : ' ';
                track.Add(letter, next, starts[i], ends[i]);
            }

            return track;
        }

        /// <summary>Guesses the timing from the text, for lines without a voice.</summary>
        /// <param name="text">The line.</param>
        /// <param name="rate">1 is a normal speaking rate.</param>
        public static SpeechTrack FromText(string text, float rate)
        {
            var track = new SpeechTrack();
            float time = 0f;
            for (int i = 0; i < text.Length; i++)
            {
                float length = LengthOf(text[i]) / Math.Max(0.25f, rate);
                track.Add(text[i], i + 1 < text.Length ? text[i + 1] : ' ', time, time + length);
                time += length;
            }

            return track;
        }

        /// <summary>Adds the strength of every shape at a moment to <paramref name="weights"/>, indexed by <see cref="MouthShape"/>.</summary>
        public void Sample(float time, float[] weights)
        {
            float total = 0f;
            foreach (Key key in _keys)
            {
                if (key.Start - Blend > time)
                {
                    break;
                }

                if (key.End + Blend < time)
                {
                    continue;
                }

                float distance = time < key.Start ? key.Start - time : time > key.End ? time - key.End : 0f;
                float weight = 0.5f + 0.5f * (float)Math.Cos(Math.PI * distance / Blend);
                weights[(int)key.Shape] += weight * key.Strength;
                total += weight;
            }

            if (total > 1f)
            {
                for (int i = 0; i < weights.Length; i++)
                {
                    weights[i] /= total;
                }
            }
        }

        private void Add(char letter, char next, float start, float end)
        {
            Duration = Math.Max(Duration, end);
            MouthShape shape = ShapeOf(letter);
            if (shape == MouthShape.Rest || end <= start)
            {
                return;
            }

            bool isVowel = shape == MouthShape.Open || shape == MouthShape.Wide || shape == MouthShape.Round;
            if (isVowel || !IsConsonant(next))
            {
                _keys.Add(new Key(shape, start, end, isVowel ? 1f : 0.85f));
                return;
            }

            // Short vowels are not written, so the mouth opens a little between two consonants.
            float middle = start + (end - start) * 0.55f;
            _keys.Add(new Key(shape, start, middle, 0.85f));
            _keys.Add(new Key(MouthShape.Open, middle, end, 0.45f));
        }

        private static bool IsConsonant(char letter)
        {
            MouthShape shape = ShapeOf(letter);
            return shape != MouthShape.Rest && shape != MouthShape.Open && shape != MouthShape.Wide && shape != MouthShape.Round;
        }

        private static float LengthOf(char letter)
        {
            switch (letter)
            {
                case '.':
                case '؟':
                case '!':
                case '…':
                case '\n':
                    return SecondsPerStop;
                case '،':
                case '؛':
                case ':':
                    return SecondsPerComma;
                case ' ':
                    return SecondsPerSpace;
                default:
                    // A written digit is a whole word when spoken.
                    return char.IsDigit(letter) ? SecondsPerLetter * 4f : ArabicText.IsDiacritic(letter) ? 0f : SecondsPerLetter;
            }
        }

        private static MouthShape ShapeOf(char letter)
        {
            switch (letter)
            {
                case 'ب':
                case 'م':
                    return MouthShape.Closed;
                case 'ف':
                    return MouthShape.LipOnTeeth;
                case 'ث':
                case 'ذ':
                case 'ظ':
                    return MouthShape.TongueBetweenTeeth;
                case 'ت':
                case 'د':
                case 'ط':
                case 'ض':
                case 'ل':
                case 'ن':
                case 'ر':
                    return MouthShape.TongueUp;
                case 'س':
                case 'ز':
                case 'ص':
                    return MouthShape.Hiss;
                case 'ش':
                case 'ج':
                    return MouthShape.Pout;
                case 'ك':
                case 'ق':
                case 'غ':
                case 'خ':
                    return MouthShape.Back;
                case 'ا':
                case 'أ':
                case 'آ':
                case 'ى':
                case 'ة':
                case 'ع':
                case 'ح':
                case 'ه':
                case 'ء':
                    return MouthShape.Open;
                case 'ي':
                case 'ئ':
                case 'إ':
                    return MouthShape.Wide;
                case 'و':
                case 'ؤ':
                    return MouthShape.Round;
                default:
                    return char.IsLetterOrDigit(letter) ? MouthShape.Open : MouthShape.Rest;
            }
        }

        private readonly struct Key
        {
            public Key(MouthShape shape, float start, float end, float strength)
            {
                Shape = shape;
                Start = start;
                End = end;
                Strength = strength;
            }

            public MouthShape Shape { get; }

            public float Start { get; }

            public float End { get; }

            public float Strength { get; }
        }
    }
}
