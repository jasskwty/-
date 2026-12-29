using System;
using System.Collections.Generic;
using System.Linq;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>How convincing the detective's written reasoning is.</summary>
    public sealed class ArgumentReview
    {
        /// <summary>0 to <see cref="ArgumentRules.MaxPoints"/>.</summary>
        public int Points { get; set; }

        public string Remark { get; set; }
    }

    /// <summary>
    /// Reads the reasoning of a request without a language model. Naming the person and the exhibits helps a little,
    /// and words of doubt cancel it.
    /// </summary>
    public static class ArgumentRules
    {
        public const int MaxPoints = 8;

        private const int MinimumLength = 40;

        private static readonly string[] WordsOfDoubt = { "أظن", "أعتقد", "أشعر", "أشك", "حدس", "إحساس", "يبدو لي", "ربما" };

        /// <summary>The first word of doubt in the text, or null.</summary>
        public static string FindDoubt(string rationale)
        {
            return rationale == null ? null : WordsOfDoubt.FirstOrDefault(rationale.Contains);
        }

        internal static int Score(string rationale, string targetName, IEnumerable<string> exhibitTitles)
        {
            if (string.IsNullOrWhiteSpace(rationale) || rationale.Trim().Length < MinimumLength || FindDoubt(rationale) != null)
            {
                return 0;
            }

            int points = 1;
            if (targetName != null && rationale.Contains(targetName.Split(' ')[0]))
            {
                points += 2;
            }

            points += Math.Min(3, exhibitTitles.Distinct().Count(rationale.Contains));
            return Math.Min(MaxPoints, points);
        }
    }
}
