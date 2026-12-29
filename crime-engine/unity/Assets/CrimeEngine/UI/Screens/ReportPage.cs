using CrimeEngine.Core.Common;
using CrimeEngine.Core.Investigation;

namespace CrimeEngine.UI
{
    /// <summary>Official papers: laboratory reports and letters from the prosecutor.</summary>
    internal static class ReportPage
    {
        public static void Write(PaperPage page, LabReport report, CaseClock clock)
        {
            page.Title(report.Title);
            page.Field("رقم التقرير", report.ReportNumber);
            page.Field("المادة المفحوصة", report.EvidenceName);
            page.Field("تاريخ الإصدار", clock.Calendar.DateWithYear(report.IssuedAt) + "، " + CaseCalendar.Clock(report.IssuedAt));
            page.Section("نص التقرير");
            page.Text(report.Body);
            page.Section("النتيجة");
            page.Text(report.Conclusion);
            if (report.AwaitsReference)
            {
                page.Text("تكتمل المضاهاة تلقائياً عند وصول عينة مرجعية من الأشخاص.", true);
            }
        }

        public static void Write(PaperPage page, WarrantDecision decision)
        {
            page.Stamp(decision.Approved ? "صدرت الموافقة" : "مرفوض", decision.Approved ? Theme.Green : Theme.Red);
            page.Text(decision.Letter);
        }
    }
}
