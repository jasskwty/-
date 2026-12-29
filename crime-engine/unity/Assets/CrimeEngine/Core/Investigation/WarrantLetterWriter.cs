using System.Collections.Generic;
using System.Linq;
using System.Text;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>
    /// Words the prosecutor's decision. The decision itself is already made by <see cref="WarrantRules"/>; this only
    /// explains it, and a refusal always says what is missing.
    /// </summary>
    internal static class WarrantLetterWriter
    {
        private static readonly string[] WordsOfDoubt = { "أظن", "أعتقد", "أشعر", "أشك", "حدس", "إحساس", "يبدو لي", "ربما", "متأكد من داخلي" };

        /// <summary>Short reasons for the interface. The letter repeats them in full sentences.</summary>
        public static List<string> Reasons(CaseContext context, WarrantRequest request, WarrantAssessment assessment, string targetName)
        {
            var reasons = new List<string>();
            foreach (FactSupport ground in assessment.Grounds.Take(4))
            {
                reasons.Add($"{ground.Fact.Text} المصدر: {SourceName(context.File, ground.SourceId)} ({StrengthWord(ground.Strength)}).");
            }

            if (assessment.Approved)
            {
                return reasons;
            }

            switch (assessment.Refusal)
            {
                case WarrantRefusal.NothingAttached:
                    reasons.Add($"لم يُرفق بالطلب شيء يتعلق ب{targetName}. الشك، مهما كان مفصلاً، ليس قرينة.");
                    break;
                case WarrantRefusal.OnlyTestimony:
                    reasons.Add("كل المرفقات أقوال. الأقوال توجه التحقيق ولا تكفي وحدها لإجراء يمس حرية الناس أو خصوصيتهم. يلزم دليل مادي أو تقرير فني واحد على الأقل.");
                    break;
                case WarrantRefusal.Insufficient:
                    reasons.AddRange(MissingElements(assessment, targetName));
                    break;
                case WarrantRefusal.NoLinkToScene:
                    reasons.Add($"الملف خالٍ مما يربط {targetName} بالموقع أو بوسيلة التنفيذ. لا قبض على أحد لمجرد أن له دافعاً.");
                    break;
                case WarrantRefusal.TimeUnknown:
                    reasons.Add("وقت الواقعة غير محدد في الملف. طلب التسجيلات بلا نطاق زمني يعني مراقبة الناس جميعاً. يلزم تقرير يحدد الوقت.");
                    break;
                case WarrantRefusal.PlaceUnknown:
                    reasons.Add("العنوان المطلوب غير ثابت في الملف. يلزم مستند يربط المكان بصاحبه.");
                    break;
                case WarrantRefusal.NothingToVerify:
                    reasons.Add($"لا توجد إفادة يمكن التحقق منها لدى جهة ما. يلزم أولاً سماع {targetName} وتحديد المكان الذي ورد في الإفادة.");
                    break;
                case WarrantRefusal.UnknownTarget:
                    reasons.Add("لا يرد في الملف شخص أو مكان بهذا الوصف.");
                    break;
            }

            string doubt = WordsOfDoubt.FirstOrDefault(w => request.Rationale != null && request.Rationale.Contains(w));
            if (doubt != null)
            {
                reasons.Add($"وردت في نص الطلب عبارة «{doubt}». النيابة تبني على ما يثبت، لا على ما يُظن.");
            }

            return reasons;
        }

        public static string Write(CaseContext context, WarrantRequest request, WarrantDecision decision)
        {
            var calendar = new CaseCalendar(context.File.CrimeDate);
            var text = new StringBuilder();
            text.Append("النيابة العامة\n");
            text.Append("قرار رقم: ").Append(decision.Number).Append('\n');
            text.Append("التاريخ: ").Append(calendar.Full(decision.DecidedAt)).Append('\n');
            text.Append("القضية: ").Append(context.File.CaseNumber).Append('\n');
            text.Append("الموضوع: ").Append(Labels.Of(request.Kind));
            if (decision.TargetName != null)
            {
                text.Append("، ").Append(decision.TargetName);
            }

            text.Append("\n\nإلى المحقق المكلف بالقضية،\n\n");
            text.Append(decision.Approved ? Approval(request.Kind, decision.TargetName) : Refusal(request.Kind));
            if (decision.Reasons.Count > 0)
            {
                text.Append("\n\nالأسباب:");
                foreach (string reason in decision.Reasons)
                {
                    text.Append("\n• ").Append(reason);
                }
            }

            if (!decision.Approved)
            {
                text.Append("\n\nيمكن إعادة تقديم الطلب عند توفر مرفقات جديدة. الطلب نفسه بالمرفقات نفسها يُرد دون نظر.");
            }

            text.Append("\n\nوكيلة النيابة: المستشارة هيفاء العامري");
            return text.ToString();
        }

        private static IEnumerable<string> MissingElements(WarrantAssessment assessment, string targetName)
        {
            yield return assessment.Threshold - assessment.Score > 20
                ? "المرفقات بعيدة عن الحد اللازم لهذا الإجراء."
                : "المرفقات جدية، لكنها لا تبلغ الحد اللازم لهذا الإجراء.";
            bool Has(FactKind kind) => assessment.Grounds.Any(g => g.Fact.Kind == kind && g.Strength >= 0.5);
            if (!Has(FactKind.PresenceAtScene) && !Has(FactKind.AccompliceLink))
            {
                yield return $"لا شيء قاطعاً يضع {targetName} في الموقع وقت الواقعة.";
            }

            if (!Has(FactKind.MeansLinked) && !Has(FactKind.AccompliceLink))
            {
                yield return $"لا شيء يربط {targetName} بوسيلة التنفيذ.";
            }

            if (!Has(FactKind.AlibiRefuted))
            {
                yield return "حجة الغياب لم تُفحص، أو لم يثبت خلافها.";
            }

            if (!Has(FactKind.MotiveEstablished))
            {
                yield return "الدافع غير موثق بمستند.";
            }
        }

        private static string Approval(WarrantKind kind, string name)
        {
            switch (kind)
            {
                case WarrantKind.AlibiRecords:
                    return $"تقرر مخاطبة الجهات الواردة في إفادة {name} للتحقق منها. ترد الإجابات تباعاً إلى ملف القضية.";
                case WarrantKind.SurveillanceFootage:
                    return "تقرر تسليم تسجيلات كاميرات الطريق للنطاق الزمني الثابت في الملف، على أن يُستبعد منها ما لا صلة له بالقضية.";
                case WarrantKind.BiometricSample:
                    return $"تقرر الإذن بأخذ بصمات ومسحة من الحمض النووي من {name}، بحضور ممثل عن النيابة.";
                case WarrantKind.PhoneRecords:
                    return $"تقرر الإذن لشركة الاتصالات بتسليم كشف اتصالات {name} وبيانات الأبراج عن الفترة محل التحقيق.";
                case WarrantKind.BankRecords:
                    return $"تقرر رفع السرية المصرفية عن حسابات {name} لمدة اثني عشر شهراً سابقة على الواقعة.";
                case WarrantKind.SearchResidence:
                    return $"تقرر الإذن بتفتيش مسكن {name}، مع مراعاة حرمة المسكن وتحرير محضر بكل ما يُضبط.";
                case WarrantKind.SearchStorage:
                    return $"تقرر الإذن بفتح {name} وتفتيشها، وتحرير محضر بكل ما يُضبط.";
                case WarrantKind.Wiretap:
                    return $"تقرر الإذن بمراقبة اتصالات {name} لمدة محدودة، وتُتلف التسجيلات التي لا صلة لها بالقضية.";
                default:
                    return $"تقرر ضبط وإحضار {name}. مدة الحجز ثمانٍ وأربعون ساعة من لحظة التنفيذ، تُتلى خلالها الحقوق قبل أي سؤال.";
            }
        }

        private static string Refusal(WarrantKind kind)
        {
            switch (kind)
            {
                case WarrantKind.Arrest:
                    return "تقرر رفض طلب الضبط والإحضار. سلب الحرية آخر إجراء لا أوله.";
                case WarrantKind.SearchResidence:
                    return "تقرر رفض طلب التفتيش. للمسكن حرمة لا ترفعها إلا قرينة مادية.";
                case WarrantKind.Wiretap:
                    return "تقرر رفض طلب المراقبة. سرية الاتصالات مصونة ما لم تثبت ضرورة جدية.";
                case WarrantKind.PhoneRecords:
                case WarrantKind.BankRecords:
                    return "تقرر رفض الطلب. السرية هي الأصل، ولا تُرفع إلا بقرينة.";
                default:
                    return "تقرر رفض الطلب.";
            }
        }

        private static string SourceName(CaseFile file, string sourceId)
        {
            EvidenceItem item = file.FindEvidence(sourceId);
            if (item != null)
            {
                return item.Name;
            }

            Statement statement = file.FindStatement(sourceId);
            return "أقوال " + file.FindCharacter(statement.SpeakerId).Name;
        }

        private static string StrengthWord(double strength)
        {
            return strength >= 0.8 ? "قوي" : strength >= 0.5 ? "متوسط" : "ضعيف";
        }
    }
}
