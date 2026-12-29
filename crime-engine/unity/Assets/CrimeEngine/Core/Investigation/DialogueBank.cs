using System;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>What happened to the person because of the detective's last move.</summary>
    public enum ReactionKind
    {
        Answered,
        Reassured,
        HeldFirm,
        Rattled,
        StoryChanged,
        Confided,
        Offended,
        AskedForLawyer,
        LawyerStepsIn,
        Confessed,
        LeftTheRoom,
        DidNotUnderstand
    }

    /// <summary>
    /// Lines for everything that is not testimony. A truthful and a lying person draw from the same lines, so the
    /// words never settle the question.
    /// </summary>
    internal static class DialogueBank
    {
        public static string Believed(Character p, DeterministicRandom random)
        {
            return p.Personality.Warmth > 0.55
                ? random.Pick(new[] { "شكراً. كنت أحتاج إلى أن يسمعني أحد.", "أقدّر ذلك. لم أنم منذ تلك الليلة." })
                : random.Pick(new[] { "جيد. لننتقل إلى السؤال التالي.", "هذا ما عندي، لا أكثر ولا أقل." });
        }

        public static string Doubted(Character p, DeterministicRandom random)
        {
            return p.Personality.Aggression > 0.55
                ? random.Pick(new[] { "هل تتهمني؟ قلها بوضوح.", "سجّل ما قلته كما هو، ولا تضع كلاماً في فمي." })
                : random.Pick(new[] { "قلت ما عندي. لن يتغير لأنك لا تصدقه.", "اسأل من تشاء. الجواب نفسه.", "ولماذا أكذب عليك؟" });
        }

        public static string WronglyAccused(Character p, DeterministicRandom random)
        {
            return p.Personality.Aggression > 0.55
                ? random.Pick(new[] { "تضع أمامي شيئاً لا علاقة له بكلامي، ثم تتهمني؟", "راجع ملفاتك قبل أن ترفع صوتك." })
                : random.Pick(new[] { "وما صلة هذا بما قلته؟", "لا أفهم. هذا لا يناقض كلامي في شيء.", "أظنك خلطت بيني وبين شخص آخر." });
        }

        public static string Cornered(Character p, DeterministicRandom random)
        {
            return p.Personality.Aggression > 0.55
                ? random.Pick(new[] { "لا تعليق.", "وماذا تريد أن أقول؟ افهمها كما تشاء." })
                : random.Pick(new[] { "أنا... لا أذكر التفاصيل. ربما خلطت بين يومين.", "أعطني لحظة. لا أعرف كيف أشرح هذا." });
        }

        public static string Silence(Character p, MindState mind, DeterministicRandom random)
        {
            if (mind.Stress > 60)
            {
                return random.Pick(new[] { "لماذا تنظر إليّ هكذا؟", "قل شيئاً. هذا الصمت لا يساعد أحداً.", "اسمع... الأمر ليس كما يبدو." });
            }

            return p.Personality.Composure > 0.6
                ? random.Pick(new[] { "خذ وقتك. لا موعد عندي.", "هل انتهينا؟" })
                : random.Pick(new[] { "هل بقي سؤال؟", "الساعة على الحائط صوتها مزعج." });
        }

        public static string Comforted(Character p, DeterministicRandom random)
        {
            return p.Personality.Warmth > 0.4
                ? random.Pick(new[] { "شكراً. لم يسألني أحد منذ ذلك اليوم كيف حالي.", "كلامك يخفف عني. أكمل، أنا أسمعك." })
                : random.Pick(new[] { "لا أحتاج إلى مواساة. أحتاج إلى أن ينتهي هذا.", "لطف منك. لنكمل." });
        }

        public static string Pressed(Character p, MindState mind, DeterministicRandom random)
        {
            if (p.Personality.Aggression > 0.55)
            {
                return random.Pick(new[] { "ارفع صوتك كما تشاء. لن يغيّر ذلك شيئاً.", "هذه ليست طريقة تكلم بها الناس." });
            }

            return mind.Stress > 55
                ? random.Pick(new[] { "أرجوك... لا تكلمني بهذه الطريقة.", "قلت لك كل شيء. ماذا تريد أكثر؟" })
                : random.Pick(new[] { "أفهم أن عملك صعب، لكن هذا لن ينفع.", "الصوت العالي لا يصنع حقيقة." });
        }

        public static string RightsHeard(Character p)
        {
            return p.Personality.Aggression > 0.55 ? "أعرف حقوقي. أكمل." : "فهمت. أكمل.";
        }

        public static string AsksForLawyer(DeterministicRandom random)
        {
            return random.Pick(new[] { "يكفي. لن أقول كلمة أخرى إلا بحضور محامٍ.", "أريد محامياً. الآن." });
        }

        public static string LawyerObjects(Character p)
        {
            return p.G("المحامي: لن يجيب موكلي عن هذا. اعرض ما لديك من أدلة، أو انتقل إلى سؤال محدد.",
                "المحامي: لن تجيب موكلتي عن هذا. اعرض ما لديك من أدلة، أو انتقل إلى سؤال محدد.");
        }

        public static string Leaves(DeterministicRandom random)
        {
            return random.Pick(new[] { "انتهيت. إن كان عندك شيء رسمي فأرسله.", "لن أبقى هنا لأسمع هذا. وداعاً." });
        }

        public static string Confused(DeterministicRandom random)
        {
            return random.Pick(new[] { "لم أفهم سؤالك. ماذا تقصد؟", "أعد السؤال بطريقة أخرى.", "عمّ تسأل بالضبط؟" });
        }

        public static string AlreadyAnswered(DeterministicRandom random)
        {
            return random.Pick(new[] { "أجبت عن هذا من قبل، والجواب نفسه.", "كما قلت لك. لا جديد عندي." });
        }

        public static string FinallyTalks(Character p)
        {
            return p.Personality.Warmth > 0.5 ? "أنت أول من سألني باحترام. هناك أمر أخفيته، ولا علاقة له بما حدث." : "هناك أمر أخفيته، ولا علاقة له بما حدث.";
        }

        /// <summary>The detective's half of the exchange, for the transcript.</summary>
        public static string DetectiveLine(InterviewMove move, Character p)
        {
            switch (move)
            {
                case InterviewMove.Believe: return "أصدقك.";
                case InterviewMove.Doubt: return p.G("لا أظن أنك تقول كل شيء.", "لا أظن أنك تقولين كل شيء.");
                case InterviewMove.Silence: return "...";
                case InterviewMove.Empathize: return p.G("أعرف أن هذه الأيام صعبة عليك. خذ وقتك.", "أعرف أن هذه الأيام صعبة عليك. خذي وقتك.");
                case InterviewMove.Pressure: return p.G("كفى مراوغة. أجب عن السؤال.", "كفى مراوغة. أجيبي عن السؤال.");
                case InterviewMove.ReadRights: return p.G("لك الحق في الصمت، ولك الحق في محامٍ، وكل ما تقوله يُدوّن في المحضر.", "لك الحق في الصمت، ولك الحق في محامٍ، وكل ما تقولينه يُدوّن في المحضر.");
                default: throw new ArgumentOutOfRangeException(nameof(move));
            }
        }
    }
}
