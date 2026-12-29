using System.Text;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>Words a result as an official report. The language stays medical and technical throughout.</summary>
    internal static class LabReportWriter
    {
        private static readonly string[] Examiners =
        {
            "د. مها العنزي", "د. خالد الرشيدي", "م. نوف المطيري", "د. سليم الحداد", "م. طارق البحر", "د. هند الكندري"
        };

        public static string Title(LabTestKind test)
        {
            return "تقرير " + Labels.Of(test);
        }

        public static string Write(CaseContext context, EvidenceItem item, LabJob job, string number, string findings, string conclusion, bool awaitsReference)
        {
            EvidenceProgress progress = context.State.Evidence[item.Id];
            var calendar = new CaseCalendar(context.File.CrimeDate);
            bool medical = job.Test == LabTestKind.Autopsy || job.Test == LabTestKind.MedicalExam;
            var text = new StringBuilder();
            text.Append(medical ? "إدارة الطب الشرعي" : "المختبر الجنائي المركزي").Append('\n');
            text.Append("تقرير رقم: ").Append(number).Append('\n');
            text.Append("القضية: ").Append(context.File.CaseNumber).Append('\n');
            text.Append("نوع الفحص: ").Append(Labels.Of(job.Test)).Append('\n');
            text.Append("موضوع الفحص: ").Append(item.Name).Append(" (حرز ").Append(progress.SealNumber).Append(")\n");
            text.Append("تاريخ الاستلام: ").Append(calendar.Full(job.SubmittedAt)).Append('\n');
            text.Append("تاريخ الإصدار: ").Append(calendar.Full(context.State.Now)).Append("\n\n");
            text.Append("أولاً: الإجراء\n").Append(job.IsComparison
                ? "أُعيد فتح الملف بعد ورود مادة جديدة للمقارنة، وأُجريت المضاهاة على العينة المحفوظة نفسها."
                : LabCatalog.Procedure(job.Test)).Append("\n\n");
            text.Append("ثانياً: النتائج\n").Append(findings).Append("\n\n");
            text.Append("ثالثاً: الخلاصة\n").Append(conclusion);
            if (awaitsReference)
            {
                text.Append("\nتبقى العينة محفوظة، وتُستكمل المضاهاة تلقائياً عند توفر مادة للمقارنة.");
            }

            if (progress.Admissibility < 1.0)
            {
                text.Append("\n\nملاحظة: وصل الحرز دون صورة توثق موضعه الأصلي. هذا لا يمس النتيجة العلمية، وقد يُثار أمام المحكمة.");
            }

            text.Append("\n\nالخبير: ").Append(Examiners[(int)job.Test % Examiners.Length]);
            return text.ToString();
        }
    }
}
