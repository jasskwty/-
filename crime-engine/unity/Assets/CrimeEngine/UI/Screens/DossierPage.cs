using CrimeEngine.Core.Common;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;

namespace CrimeEngine.UI
{
    /// <summary>The first page of the file, as the briefing and the case file show it.</summary>
    internal static class DossierPage
    {
        public static void Write(PaperPage page, InvestigationSession session)
        {
            CaseDossier dossier = session.Dossier;
            CaseCalendar calendar = session.Clock.Calendar;
            page.Clear();
            page.Title(dossier.Title);
            page.Field("رقم القضية", dossier.CaseNumber);
            page.Field("التصنيف الأولي", dossier.CategoryLabel);
            page.Field("وقت البلاغ", calendar.DateWithYear(dossier.ReportedAt) + "، " + CaseCalendar.Clock(dossier.ReportedAt));
            page.Field("المكان", session.Scene.Find(dossier.CrimeSceneId).Name + "، " + session.Scene.Find(dossier.CrimeSceneId).Address);
            page.Field("الطقس", dossier.Weather);

            page.Section(SubjectHeading(dossier.SubjectKind));
            page.Text(dossier.SubjectName);
            page.Text(dossier.SubjectSummary, true);

            page.Section("نص البلاغ");
            page.Text(dossier.EmergencyCallTranscript);

            page.Section("محضر أول دورية");
            page.Text(dossier.FirstResponderReport);

            page.Section("التكليف");
            page.Text(dossier.Briefing);

            page.Section("الأشخاص");
            foreach (PersonView person in dossier.People)
            {
                page.Bullet(person.Name + "، " + person.Relation + (person.IsReporter ? "، مصدر البلاغ" : string.Empty), Theme.PaperDim);
            }

            page.ToTop();
        }

        private static string SubjectHeading(SubjectKind kind)
        {
            switch (kind)
            {
                case SubjectKind.Deceased:
                case SubjectKind.Injured:
                    return "الضحية";
                case SubjectKind.Owner:
                    return "الطرف المتضرر";
                default:
                    return "الجهة المتضررة";
            }
        }
    }
}
