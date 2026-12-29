using System.Collections.Generic;
using System.Text;

namespace CrimeEngine.Core.Text
{
    /// <summary>
    /// Prepares Arabic for a renderer that draws glyphs one after another without a shaping engine, such as TextMeshPro.
    /// Letters are replaced by their joined presentation forms, lam-alef becomes one glyph, and runs of Latin letters
    /// and digits are reversed so they still read left to right once the renderer lays the line out from right to left.
    /// Text without Arabic passes through unchanged.
    /// </summary>
    public static class ArabicShaper
    {
        private const char Lam = '\u0644';
        private const char Tatweel = '\u0640';

        /// <summary>Isolated, final, initial and medial form of each letter. Zero marks a form that does not exist.</summary>
        private static readonly Dictionary<char, char[]> Forms = new Dictionary<char, char[]>
        {
            ['\u0621'] = new[] { '\uFE80', '\0', '\0', '\0' },
            ['\u0622'] = new[] { '\uFE81', '\uFE82', '\0', '\0' },
            ['\u0623'] = new[] { '\uFE83', '\uFE84', '\0', '\0' },
            ['\u0624'] = new[] { '\uFE85', '\uFE86', '\0', '\0' },
            ['\u0625'] = new[] { '\uFE87', '\uFE88', '\0', '\0' },
            ['\u0626'] = new[] { '\uFE89', '\uFE8A', '\uFE8B', '\uFE8C' },
            ['\u0627'] = new[] { '\uFE8D', '\uFE8E', '\0', '\0' },
            ['\u0628'] = new[] { '\uFE8F', '\uFE90', '\uFE91', '\uFE92' },
            ['\u0629'] = new[] { '\uFE93', '\uFE94', '\0', '\0' },
            ['\u062A'] = new[] { '\uFE95', '\uFE96', '\uFE97', '\uFE98' },
            ['\u062B'] = new[] { '\uFE99', '\uFE9A', '\uFE9B', '\uFE9C' },
            ['\u062C'] = new[] { '\uFE9D', '\uFE9E', '\uFE9F', '\uFEA0' },
            ['\u062D'] = new[] { '\uFEA1', '\uFEA2', '\uFEA3', '\uFEA4' },
            ['\u062E'] = new[] { '\uFEA5', '\uFEA6', '\uFEA7', '\uFEA8' },
            ['\u062F'] = new[] { '\uFEA9', '\uFEAA', '\0', '\0' },
            ['\u0630'] = new[] { '\uFEAB', '\uFEAC', '\0', '\0' },
            ['\u0631'] = new[] { '\uFEAD', '\uFEAE', '\0', '\0' },
            ['\u0632'] = new[] { '\uFEAF', '\uFEB0', '\0', '\0' },
            ['\u0633'] = new[] { '\uFEB1', '\uFEB2', '\uFEB3', '\uFEB4' },
            ['\u0634'] = new[] { '\uFEB5', '\uFEB6', '\uFEB7', '\uFEB8' },
            ['\u0635'] = new[] { '\uFEB9', '\uFEBA', '\uFEBB', '\uFEBC' },
            ['\u0636'] = new[] { '\uFEBD', '\uFEBE', '\uFEBF', '\uFEC0' },
            ['\u0637'] = new[] { '\uFEC1', '\uFEC2', '\uFEC3', '\uFEC4' },
            ['\u0638'] = new[] { '\uFEC5', '\uFEC6', '\uFEC7', '\uFEC8' },
            ['\u0639'] = new[] { '\uFEC9', '\uFECA', '\uFECB', '\uFECC' },
            ['\u063A'] = new[] { '\uFECD', '\uFECE', '\uFECF', '\uFED0' },
            ['\u0641'] = new[] { '\uFED1', '\uFED2', '\uFED3', '\uFED4' },
            ['\u0642'] = new[] { '\uFED5', '\uFED6', '\uFED7', '\uFED8' },
            ['\u0643'] = new[] { '\uFED9', '\uFEDA', '\uFEDB', '\uFEDC' },
            ['\u0644'] = new[] { '\uFEDD', '\uFEDE', '\uFEDF', '\uFEE0' },
            ['\u0645'] = new[] { '\uFEE1', '\uFEE2', '\uFEE3', '\uFEE4' },
            ['\u0646'] = new[] { '\uFEE5', '\uFEE6', '\uFEE7', '\uFEE8' },
            ['\u0647'] = new[] { '\uFEE9', '\uFEEA', '\uFEEB', '\uFEEC' },
            ['\u0648'] = new[] { '\uFEED', '\uFEEE', '\0', '\0' },
            ['\u0649'] = new[] { '\uFEEF', '\uFEF0', '\0', '\0' },
            ['\u064A'] = new[] { '\uFEF1', '\uFEF2', '\uFEF3', '\uFEF4' }
        };

        /// <summary>Isolated and final form of lam followed by each alef.</summary>
        private static readonly Dictionary<char, char[]> LamAlef = new Dictionary<char, char[]>
        {
            ['\u0622'] = new[] { '\uFEF5', '\uFEF6' },
            ['\u0623'] = new[] { '\uFEF7', '\uFEF8' },
            ['\u0625'] = new[] { '\uFEF9', '\uFEFA' },
            ['\u0627'] = new[] { '\uFEFB', '\uFEFC' }
        };

        /// <summary>True when the text needs right-to-left layout.</summary>
        public static bool ContainsArabic(string text)
        {
            if (text == null)
            {
                return false;
            }

            foreach (char c in text)
            {
                if ((c >= '\u0600' && c <= '\u06FF') || (c >= '\uFE70' && c <= '\uFEFC'))
                {
                    return true;
                }
            }

            return false;
        }

        /// <summary>
        /// Returns the text in reading order with joined letters, ready for a component that lays characters out from
        /// right to left. Rich text tags in angle brackets are kept as they are.
        /// </summary>
        public static string Shape(string text)
        {
            if (!ContainsArabic(text))
            {
                return text;
            }

            var result = new StringBuilder(text.Length);
            int start = 0;
            while (start <= text.Length)
            {
                int end = text.IndexOf('\n', start);
                if (end < 0)
                {
                    end = text.Length;
                }

                ShapeLine(text, start, end, result);
                if (end < text.Length)
                {
                    result.Append('\n');
                }

                start = end + 1;
            }

            return result.ToString();
        }

        private static void ShapeLine(string text, int start, int end, StringBuilder result)
        {
            int i = start;
            while (i < end)
            {
                char c = text[i];
                if (c == '<' && TagEnd(text, i, end) is int tagEnd && tagEnd > i)
                {
                    result.Append(text, i, tagEnd - i + 1);
                    i = tagEnd + 1;
                    continue;
                }

                if (ArabicText.IsDiacritic(c))
                {
                    i++;
                    continue;
                }

                if (IsLeftToRight(c) || IsSign(text, i, start, end))
                {
                    int runEnd = RunEnd(text, i, end);
                    for (int k = runEnd - 1; k >= i; k--)
                    {
                        result.Append(text[k]);
                    }

                    i = runEnd;
                    continue;
                }

                if (Forms.ContainsKey(c) || c == Tatweel)
                {
                    i = AppendLetter(text, i, start, end, result);
                    continue;
                }

                result.Append(Mirror(c));
                i++;
            }
        }

        private static int AppendLetter(string text, int index, int start, int end, StringBuilder result)
        {
            char c = text[index];
            if (c == Tatweel)
            {
                result.Append(c);
                return index + 1;
            }

            bool joinsPrevious = JoinsForward(Previous(text, index, start));
            int nextIndex = NextIndex(text, index, end);
            char next = nextIndex < 0 ? '\0' : text[nextIndex];
            if (c == Lam && LamAlef.TryGetValue(next, out char[] ligature))
            {
                result.Append(ligature[joinsPrevious ? 1 : 0]);
                return nextIndex + 1;
            }

            char[] forms = Forms[c];
            bool joinsNext = forms[2] != '\0' && AcceptsPrevious(next);
            bool attachesBack = joinsPrevious && forms[1] != '\0';
            int form = joinsNext ? (attachesBack ? 3 : 2) : attachesBack ? 1 : 0;
            result.Append(forms[form]);
            return index + 1;
        }

        /// <summary>The letter before, skipping diacritics and tags. Zero at a word boundary.</summary>
        private static char Previous(string text, int index, int start)
        {
            for (int i = index - 1; i >= start; i--)
            {
                char c = text[i];
                if (ArabicText.IsDiacritic(c))
                {
                    continue;
                }

                if (c == '>')
                {
                    int open = text.LastIndexOf('<', i, i - start + 1);
                    if (open >= start && TagEnd(text, open, index) == i)
                    {
                        i = open;
                        continue;
                    }
                }

                return c;
            }

            return '\0';
        }

        private static int NextIndex(string text, int index, int end)
        {
            for (int i = index + 1; i < end; i++)
            {
                char c = text[i];
                if (ArabicText.IsDiacritic(c))
                {
                    continue;
                }

                if (c == '<')
                {
                    int close = TagEnd(text, i, end);
                    if (close > i)
                    {
                        i = close;
                        continue;
                    }
                }

                return i;
            }

            return -1;
        }

        private static bool JoinsForward(char c)
        {
            return c == Tatweel || (Forms.TryGetValue(c, out char[] forms) && forms[2] != '\0');
        }

        private static bool AcceptsPrevious(char c)
        {
            return c == Tatweel || (Forms.TryGetValue(c, out char[] forms) && forms[1] != '\0');
        }

        /// <summary>Index of the closing bracket when a tag starts here, otherwise -1.</summary>
        private static int TagEnd(string text, int index, int end)
        {
            if (index + 1 >= end || text[index] != '<')
            {
                return -1;
            }

            char first = text[index + 1];
            bool looksLikeTag = first == '/' || first == '#' || (first >= 'a' && first <= 'z') || (first >= 'A' && first <= 'Z');
            if (!looksLikeTag)
            {
                return -1;
            }

            int close = text.IndexOf('>', index, end - index);
            return close;
        }

        /// <summary>
        /// A plus or minus directly in front of a number belongs to it. After a letter it is only a hyphen, as in the
        /// number of a seal.
        /// </summary>
        private static bool IsSign(string text, int index, int start, int end)
        {
            char c = text[index];
            bool isBeforeNumber = index + 1 < end && text[index + 1] >= '0' && text[index + 1] <= '9';
            return (c == '+' || c == '-') && isBeforeNumber && (index == start || !char.IsLetter(text[index - 1]));
        }

        /// <summary>Digits of either script are written left to right, even inside Arabic.</summary>
        private static bool IsLeftToRight(char c)
        {
            return (c >= '0' && c <= '9') || (c >= '\u0660' && c <= '\u0669') || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '\u00C0' && c <= '\u024F');
        }

        /// <summary>
        /// End of a left-to-right run. Signs inside a number, a time, a code or an address stay with it, but only when
        /// more of the run follows.
        /// </summary>
        private static int RunEnd(string text, int index, int end)
        {
            int last = index;
            for (int i = index; i < end; i++)
            {
                char c = text[i];
                if (IsLeftToRight(c))
                {
                    last = i;
                }
                else if (!IsConnector(c) || i - last > 1)
                {
                    break;
                }
            }

            int runEnd = last + 1;
            if (runEnd < end && (text[runEnd] == '%' || text[runEnd] == '\u00B0'))
            {
                runEnd++;
            }

            return runEnd;
        }

        private static bool IsConnector(char c)
        {
            return c == ':' || c == '.' || c == ',' || c == '/' || c == '-' || c == '_' || c == '@' || c == '#' || c == '+' || c == ' ';
        }

        private static char Mirror(char c)
        {
            switch (c)
            {
                case '(': return ')';
                case ')': return '(';
                case '[': return ']';
                case ']': return '[';
                case '{': return '}';
                case '}': return '{';
                case '«': return '»';
                case '»': return '«';
                case '<': return '>';
                case '>': return '<';
                default: return c;
            }
        }
    }
}
