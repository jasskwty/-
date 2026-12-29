using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Model;
using CrimeEngine.Core.Text;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>
    /// Understands a typed question without any network: it scores the topics by the words used and picks the closest
    /// open question. A language model can replace it, but the game never depends on one.
    /// </summary>
    internal static class QuestionMatcher
    {
        private const double Accepted = 1.0;

        private static readonly Dictionary<TopicKind, HashSet<string>> Vocabulary = new Dictionary<TopicKind, HashSet<string>>
        {
            [TopicKind.Whereabouts] = Words("أين مكان كنت ليلة الليلة تلك وقت الواقعة ساعة موجود خرجت بيت حجة غياب مساء نمت تحركاتك"),
            [TopicKind.Relationship] = Words("علاقة علاقتك تعرف خلاف خلافات مشكلة شجار صداقة تصف بينكم بينك كره عداوة تهديد"),
            [TopicKind.LastContact] = Words("آخر تواصل اتصال اتصلت مكالمة رسالة تكلمت متى رأيت التقيت لقاء هاتف"),
            [TopicKind.SceneAccess] = Words("مفتاح مفاتيح دخول تدخل رمز باب قفل الموقع بطاقة لمست شيء وصول الشرطة"),
            [TopicKind.Observations] = Words("لاحظت غريب معتاد سمعت رأيت شاهدت صوت تصرف مرتبك ملف وظيفي"),
            [TopicKind.Suspicions] = Words("تشك شك برأيك دافع مستفيد عدو أعداء فعلها الفاعل القاتل السارق من متهم رأيك"),
            [TopicKind.Finances] = Words("مال فلوس دين ديون قرض اقترضت بنك حساب راتب ميراث وصية تأمين مبلغ اختلاس أرباح"),
            [TopicKind.Secret] = Words("تخفي تخفين سر أسرار حقيقة صارحني كذبت")
        };

        /// <summary>Returns the question that fits best, or null when nothing is close enough.</summary>
        public static InterviewQuestion Match(string typed, IReadOnlyList<InterviewQuestion> open)
        {
            List<string> words = ArabicText.Stems(typed);
            if (words.Count == 0)
            {
                return null;
            }

            InterviewQuestion best = null;
            double bestScore = 0;
            foreach (InterviewQuestion question in open)
            {
                double score = Score(words, question);
                if (score > bestScore)
                {
                    bestScore = score;
                    best = question;
                }
            }

            return bestScore >= Accepted ? best : null;
        }

        private static double Score(List<string> words, InterviewQuestion question)
        {
            var own = new HashSet<string>(ArabicText.Stems(question.Text));
            double score = words.Count(own.Contains) * 1.0;
            if (Vocabulary.TryGetValue(question.Topic, out HashSet<string> topic))
            {
                score += words.Count(topic.Contains) * 0.8;
            }

            if (question.EvidenceName != null)
            {
                List<string> name = ArabicText.Stems(question.EvidenceName);
                int hits = name.Count(words.Contains);
                score = hits == 0 ? 0 : score + 1.5 * hits / Math.Max(1, name.Count);
            }

            // Prefer what has not been asked yet when two questions fit equally well.
            return question.WasAsked ? score * 0.9 : score;
        }

        private static HashSet<string> Words(string list)
        {
            return new HashSet<string>(ArabicText.Stems(list));
        }
    }
}
