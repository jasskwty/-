using System;
using System.Collections.Generic;
using System.Text;

namespace CrimeEngine.Core.Text
{
    /// <summary>Folds spelling variants, so typed Arabic can be compared with written Arabic.</summary>
    public static class ArabicText
    {
        private static readonly string[] Prefixes = { "وال", "بال", "كال", "فال", "لل", "ال", "و", "ف", "ب", "ل", "ك" };
        private static readonly string[] Suffixes = { "هما", "كما", "تما", "ها", "هم", "كم", "نا", "ين", "ون", "ات", "ان", "ية", "ته", "تك", "تم", "ه", "ك", "ي", "ة", "ا", "ت" };

        /// <summary>
        /// Drops diacritics and elongation and unifies the letters people mix up when typing: hamza carriers, final ya
        /// and alef maqsura, ta marbuta and ha.
        /// </summary>
        public static string Normalize(string text)
        {
            if (string.IsNullOrEmpty(text))
            {
                return string.Empty;
            }

            var result = new StringBuilder(text.Length);
            bool space = true;
            foreach (char c in text)
            {
                if (IsDiacritic(c) || c == '\u0640')
                {
                    continue;
                }

                char folded = Fold(c);
                if (char.IsLetterOrDigit(folded))
                {
                    result.Append(char.ToLowerInvariant(folded));
                    space = false;
                }
                else if (!space)
                {
                    result.Append(' ');
                    space = true;
                }
            }

            return result.ToString().TrimEnd();
        }

        /// <summary>Words of a sentence reduced to rough stems, without the most common particles.</summary>
        public static List<string> Stems(string text)
        {
            var stems = new List<string>();
            foreach (string word in Normalize(text).Split(new[] { ' ' }, StringSplitOptions.RemoveEmptyEntries))
            {
                string stem = Stem(word);
                if (stem.Length >= 2)
                {
                    stems.Add(stem);
                }
            }

            return stems;
        }

        public static string Stem(string normalizedWord)
        {
            string word = normalizedWord;
            foreach (string prefix in Prefixes)
            {
                if (word.Length - prefix.Length >= 3 && word.StartsWith(prefix, StringComparison.Ordinal))
                {
                    word = word.Substring(prefix.Length);
                    break;
                }
            }

            foreach (string suffix in Suffixes)
            {
                if (word.Length - suffix.Length >= 3 && word.EndsWith(suffix, StringComparison.Ordinal))
                {
                    word = word.Substring(0, word.Length - suffix.Length);
                    break;
                }
            }

            return word;
        }

        public static bool IsDiacritic(char c)
        {
            return (c >= '\u064B' && c <= '\u065F') || c == '\u0670' || (c >= '\u0610' && c <= '\u061A') || (c >= '\u06D6' && c <= '\u06ED');
        }

        private static char Fold(char c)
        {
            switch (c)
            {
                case 'أ':
                case 'إ':
                case 'آ':
                case 'ٱ': return 'ا';
                case 'ى':
                case 'ئ': return 'ي';
                case 'ؤ': return 'و';
                case 'ة': return 'ه';
                default:
                    return c >= '٠' && c <= '٩' ? (char)('0' + (c - '٠')) : c;
            }
        }
    }
}
