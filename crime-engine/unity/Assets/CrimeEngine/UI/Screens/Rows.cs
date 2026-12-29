using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Investigation;

namespace CrimeEngine.UI
{
    /// <summary>How the things of the file look as one line of a list, the same on every screen.</summary>
    internal static class Rows
    {
        public static RowContent Of(UiKit kit, EvidenceView item)
        {
            return new RowContent
            {
                Icon = kit.Assets.OfEvidence(item.ModelId),
                Title = item.Name,
                Detail = item.LocationName + "، " + item.NatureLabel,
                Badge = item.IsRecord ? string.Empty : item.IsCollected ? item.SealNumber : item.IsPhotographed ? "مصوَّر" : "في مكانه",
                BadgeColor = item.IsCollected ? Theme.Green : Theme.Dim
            };
        }

        public static RowContent Of(UiKit kit, SuspectFile file)
        {
            return new RowContent
            {
                Icon = kit.Assets.OfPerson(file.Person),
                Title = file.Person.Name,
                Detail = file.Person.Relation + "، " + file.Person.Occupation,
                Badge = file.HasConfessed ? "اعتراف" : file.InCustody ? "رهن التوقيف" : file.HasLawyer ? "بمحامٍ" : string.Empty,
                BadgeColor = file.HasConfessed ? Theme.Red : Theme.Amber
            };
        }

        public static RowContent Of(LabReport report, bool isUnread)
        {
            return new RowContent
            {
                Title = report.Title,
                Detail = report.EvidenceName + "، " + report.ReportNumber,
                Badge = isUnread ? "جديد" : report.AwaitsReference ? "بانتظار عينة" : string.Empty,
                BadgeColor = isUnread ? Theme.Amber : Theme.Dim
            };
        }

        public static RowContent Of(WarrantDecision decision)
        {
            return new RowContent
            {
                Title = Labels.Of(decision.Kind),
                Detail = (decision.TargetName ?? "محيط الموقع") + "، " + decision.Number,
                Badge = decision.Approved ? "موافقة" : "مرفوض",
                BadgeColor = decision.Approved ? Theme.Green : Theme.Red
            };
        }

        /// <summary>Custody, lawyer and samples in one sentence, or an empty string.</summary>
        public static string StateOf(SuspectFile file, CaseClock clock)
        {
            string text = string.Empty;
            void Add(string part)
            {
                text += text.Length > 0 ? "، " + part : part;
            }

            if (file.HasConfessed)
            {
                Add("سُجّل اعتراف");
            }

            if (file.InCustody)
            {
                Add("رهن التوقيف حتى " + clock.Calendar.Date(file.CustodyEndsAt) + " " + CaseCalendar.Clock(file.CustodyEndsAt));
            }

            if (file.HasLawyer)
            {
                Add("بحضور محامٍ");
            }

            if (file.HasSamples)
            {
                Add("عينة المضاهاة في المختبر");
            }
            else if (file.RefusedSamples)
            {
                Add("لا موافقة على أخذ عينة");
            }

            return text;
        }
    }
}
