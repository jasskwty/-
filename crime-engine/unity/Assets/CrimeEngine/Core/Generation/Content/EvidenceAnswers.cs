using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Content
{
    /// <summary>
    /// What a person says when shown an item. The culprit answers from the same lines as everybody else, so neither the
    /// wording nor the number of available questions ever gives anyone away.
    /// </summary>
    internal static class EvidenceAnswers
    {
        private static readonly string[] Unfamiliar =
        {
            "هذه أول مرة أراه فيها. ولماذا تسألني أنا؟",
            "لا أعرف هذا الشيء. لم يلفت نظري من قبل.",
            "ربما رأيت مثله في مكان ما. لا أستطيع أن أجزم."
        };

        private static readonly string[] Belongings =
        {
            "غرض قديم من أغراض البيت. نسيت أنه موجود أصلاً.",
            "هذا من أغراض البيت. لا أذكر متى اشتريته."
        };

        private static readonly string[] Traces =
        {
            "هذه أمور يعرفها خبراؤكم. لا أستطيع أن أقول شيئاً عن أثر كهذا.",
            "أثر في مكان يدخله الناس كل يوم. ماذا يُفترض أن أقول؟"
        };

        private static readonly string[] Papers =
        {
            "لم أر هذه الورقة من قبل. لا أعرف من كتبها.",
            "ورقة بين مئات الأوراق. لم تمر عليّ."
        };

        private static readonly string[] Records =
        {
            "السجل أمامكم. قلت ما عندي.",
            "اسألوا من أصدر هذا السجل. أنا لا أقرأ مثل هذه الكشوف."
        };

        public static string For(EvidenceItem item, Character person)
        {
            if (item.IsDelivered)
            {
                return Pick(Records, item, person);
            }

            if (item.LocationId == CaseComposition.StorageId)
            {
                return "مخزن يملك مفتاحه أكثر من شخص. لا أعرف ما فيه.";
            }

            bool atOwnHome = item.LocationId == person.ResidenceId;
            if (!atOwnHome && item.LocationId.StartsWith(CaseComposition.HomePrefix, System.StringComparison.Ordinal))
            {
                return "هذا من بيت غيري. كيف لي أن أعرف؟";
            }

            if (EvidenceModels.IsSurfaceTrace(item.ModelId))
            {
                return Pick(Traces, item, person);
            }

            switch (item.ModelId)
            {
                case EvidenceModels.BodySheet:
                case EvidenceModels.BodyOutline:
                    return "لا أستطيع أن أنظر إلى هذا. أبعد الصورة من فضلك.";
                case EvidenceModels.Phone:
                    return atOwnHome ? "هاتفي، نعم. لا شيء فيه يستحق كل هذا الاهتمام." : "هاتف؟ لم ألمسه، ولا أعرف رمزه.";
                case EvidenceModels.BurnerPhone:
                    return atOwnHome ? "هاتف قديم نسيت أنه عندي. لا أستخدمه منذ سنوات." : "ليس هاتفي. لم أره مع أحد.";
                case EvidenceModels.UsbDrive:
                    return "ذاكرة قديمة، مثلها عشرات في كل مكان. لا أعرف ما عليها.";
                case EvidenceModels.Laptop:
                    return atOwnHome ? "جهازي للبريد والأخبار، لا أكثر." : "جهاز يستخدمه أكثر من شخص. لماذا أنا بالذات؟";
                case EvidenceModels.AlarmPanel:
                    return "النظام يعرفه أكثر من شخص. لا يعني هذا شيئاً.";
                case EvidenceModels.CargoCrate:
                    return "تمر من هنا مئات الصناديق كل أسبوع. لا أذكر هذا الصندوق.";
                case EvidenceModels.Jacket:
                    return atOwnHome ? "سترة عادية غُسلت كما تُغسل بقية الملابس. ما الغريب في ذلك؟" : "ليست سترتي.";
                case EvidenceModels.PillBottle:
                    return atOwnHome ? "دواء قديم. نسيته في مكانه." : "لم ألمس هذه العبوة. لا علاقة لي بها.";
                case EvidenceModels.Contract:
                    return "هذا العقد لم يمر عليّ. لا أعرف من أعدّه.";
                case EvidenceModels.Ledger:
                    return atOwnHome ? "حسابات شخصية. لا تهم أحداً غيري." : "هذا الدفتر ليس من عملي. لم أفتحه يوماً.";
                case EvidenceModels.Document:
                case EvidenceModels.NoteTorn:
                case EvidenceModels.Envelope:
                case EvidenceModels.Receipt:
                    return atOwnHome ? "أوراق خاصة لا علاقة لها بما حدث." : Pick(Papers, item, person);
                default:
                    return Pick(atOwnHome ? Belongings : Unfamiliar, item, person);
            }
        }

        private static string Pick(string[] lines, EvidenceItem item, Character person)
        {
            int number = item.VariationSeed & 0x7fffffff;
            foreach (char letter in person.Id)
            {
                number = (number * 31 + letter) & 0x7fffffff;
            }

            return lines[number % lines.Length];
        }
    }
}
