using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Ai
{
    /// <summary>
    /// Checks every line a language model writes. The model may change how something is said, never what is said: the
    /// same times, amounts, people and places must come back, and nothing new may appear.
    /// </summary>
    internal sealed class TextGuard
    {
        private static readonly Regex Numbers = new Regex(@"\d+(?:[:/.,]\d+)*", RegexOptions.CultureInvariant);
        private static readonly Regex Latin = new Regex(@"[A-Za-z]{2,}", RegexOptions.CultureInvariant);
        private static readonly Regex Negation = new Regex(@"(?:^|\s)(?:و|ف)?(?:لا|لم|لن|ليس|ليست|لست|ما|بلا|دون|غير)(?=\s)", RegexOptions.CultureInvariant);

        /// <summary>The game stays professional even when the model does not.</summary>
        private static readonly string[] Unwelcome = { "أشلاء", "دموي", "بشع", "مقزز", "تشويه", "تمزيق", "اغتصاب", "عارية", "تعذيب" };

        private readonly List<string[]> _people;
        private readonly List<string> _places;

        public TextGuard(CaseFile file)
        {
            _people = file.Characters.Select(c => c.Name)
                .Concat(file.Subject.IsPerson ? new[] { file.Subject.Name } : Array.Empty<string>())
                .Select(name => new[] { name, name.Split(' ')[0] })
                .ToList();
            _places = PlaceBank.AlibiPlaces.Select(p => p.Name)
                .Concat(PlaceBank.Districts)
                .Concat(file.Characters.SelectMany(c => c.TrueWhereabouts).Select(w => w.PlaceName))
                .Where(name => !string.IsNullOrEmpty(name))
                .Distinct()
                .ToList();
        }

        /// <summary>Whether the new wording says the same thing. When it does not, the reason names the first problem.</summary>
        public bool Accepts(string original, string rewritten, out string reason)
        {
            if (!IsPlainArabic(rewritten, original, out reason))
            {
                return false;
            }

            if (rewritten.Length > original.Length * 1.8 + 50)
            {
                reason = "too long";
                return false;
            }

            if (!SameNumbers(original, rewritten))
            {
                reason = "numbers differ";
                return false;
            }

            foreach (string[] names in _people)
            {
                bool before = Mentions(original, names[1]);
                bool after = Mentions(rewritten, names[1]);
                if (before != after)
                {
                    reason = (before ? "missing person " : "new person ") + names[0];
                    return false;
                }
            }

            foreach (string place in _places)
            {
                if (original.Contains(place) != rewritten.Contains(place))
                {
                    reason = "place changed: " + place;
                    return false;
                }
            }

            if (Negation.IsMatch(original) && !Negation.IsMatch(rewritten))
            {
                reason = "a denial was lost";
                return false;
            }

            reason = null;
            return true;
        }

        /// <summary>For replies that must not contain any information at all.</summary>
        public bool AcceptsSmallTalk(string question, string reply, out string reason)
        {
            if (!IsPlainArabic(reply, question, out reason))
            {
                return false;
            }

            if (reply.Length > 260)
            {
                reason = "too long";
                return false;
            }

            if (Numbers.IsMatch(reply))
            {
                reason = "contains a number";
                return false;
            }

            string[] stranger = _people.FirstOrDefault(names => Mentions(reply, names[1]) && !Mentions(question, names[1]));
            if (stranger != null)
            {
                reason = "brings up " + stranger[0];
                return false;
            }

            string place = _places.FirstOrDefault(p => reply.Contains(p) && !question.Contains(p));
            if (place != null)
            {
                reason = "brings up " + place;
                return false;
            }

            reason = null;
            return true;
        }

        private static bool IsPlainArabic(string text, string reference, out string reason)
        {
            if (string.IsNullOrWhiteSpace(text) || !Text.ArabicShaper.ContainsArabic(text))
            {
                reason = "not Arabic";
                return false;
            }

            if (Latin.IsMatch(text) && !Latin.IsMatch(reference))
            {
                reason = "contains Latin words";
                return false;
            }

            if (text.IndexOfAny(new[] { '<', '>', '{', '}', '*', '#' }) >= 0)
            {
                reason = "contains markup";
                return false;
            }

            string unwelcome = Unwelcome.FirstOrDefault(text.Contains);
            reason = unwelcome == null ? null : "tone: " + unwelcome;
            return unwelcome == null;
        }

        private static bool SameNumbers(string original, string rewritten)
        {
            List<string> before = Numbers.Matches(original).Cast<Match>().Select(m => m.Value).OrderBy(v => v, StringComparer.Ordinal).ToList();
            List<string> after = Numbers.Matches(rewritten).Cast<Match>().Select(m => m.Value).OrderBy(v => v, StringComparer.Ordinal).ToList();
            return before.SequenceEqual(after);
        }

        /// <summary>Finds a name as a word, also with an attached particle such as ب or ل.</summary>
        private static bool Mentions(string text, string name)
        {
            int index = text.IndexOf(name, StringComparison.Ordinal);
            while (index >= 0)
            {
                int end = index + name.Length;
                bool endsWord = end >= text.Length || !char.IsLetter(text[end]);
                int wordStart = index;
                while (wordStart > 0 && char.IsLetter(text[wordStart - 1]))
                {
                    wordStart--;
                }

                if (endsWord && index - wordStart <= 2)
                {
                    return true;
                }

                index = text.IndexOf(name, index + 1, StringComparison.Ordinal);
            }

            return false;
        }
    }
}
