using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using CrimeEngine.Gameplay;
using UnityEngine;

namespace CrimeEngine.UI
{
    /// <summary>Everything the detective knows, sorted. The list is on the right and the page on the left.</summary>
    public sealed class CaseFileScreen : ScreenView
    {
        private const int Summary = 0;
        private const int Evidence = 1;
        private const int People = 2;
        private const int Reports = 3;
        private const int Warrants = 4;
        private const int JournalTab = 5;

        private readonly string[] _selected = new string[6];
        private TabRow _tabs;
        private RectTransform _listArea;
        private PaperPage _page;
        private SelectionList<Lead> _leads;
        private SelectionList<EvidenceView> _evidence;
        private SelectionList<SuspectFile> _people;
        private SelectionList<LabReport> _reports;
        private SelectionList<WarrantDecision> _warrants;

        protected override void Build()
        {
            RectTransform area = BuildFrame("ملف القضية");
            _tabs = new TabRow(Kit, area, "الملخص", "الأدلة", "الأشخاص", "تقارير المختبر", "النيابة", "السجل");
            _tabs.Root.Top(50f);
            _tabs.Changed += _ => Show();

            _listArea = Kit.Box(area, "Lists").Slice(0.62f, 1f, 68f, 0f, 24f);
            _page = Kit.Paper(area, "Page");
            _page.Sheet.Slice(0f, 0.62f, 68f, 0f, 24f);

            _leads = new SelectionList<Lead>(Kit, _listArea, "لا خيوط مفتوحة الآن.", lead => lead.Text, Describe);
            _evidence = new SelectionList<EvidenceView>(Kit, _listArea, "لم يُعثر على أي دليل بعد.", item => item.Id, item => Rows.Of(Kit, item));
            _people = new SelectionList<SuspectFile>(Kit, _listArea, string.Empty, file => file.Person.Id, file => Rows.Of(Kit, file));
            _reports = new SelectionList<LabReport>(Kit, _listArea, "لم تصل تقارير بعد.", report => report.Id, Describe);
            _warrants = new SelectionList<WarrantDecision>(Kit, _listArea, "لم تُقدَّم طلبات بعد.", decision => decision.Id, Describe);
            _leads.Root.Fill();
            _evidence.Root.Fill();
            _people.Root.Fill();
            _reports.Root.Fill();
            _warrants.Root.Fill();
            _leads.Picked += _ => _leads.Select(null);
            _evidence.Picked += item => Pick(Evidence, item.Id);
            _people.Picked += file => Pick(People, file.Person.Id);
            _reports.Picked += report => Pick(Reports, report.Id);
            _warrants.Picked += decision => Pick(Warrants, decision.Id);
        }

        protected override void Refresh()
        {
            Show();
        }

        private static RowContent Describe(Lead lead)
        {
            return new RowContent { Title = lead.Text, IsDim = !lead.IsHint };
        }

        private RowContent Describe(LabReport report)
        {
            return Rows.Of(report, Game.Laboratory.IsUnread(report.Id));
        }

        private static RowContent Describe(WarrantDecision decision)
        {
            return Rows.Of(decision);
        }

        private void Pick(int tab, string id)
        {
            _selected[tab] = id;
            WritePage();
        }

        private void Show()
        {
            int tab = _tabs.Active;
            int unread = Game.Laboratory.UnreadCount;
            _tabs.Rename(Reports, unread > 0 ? "تقارير المختبر (" + unread + ")" : "تقارير المختبر");
            _leads.Root.gameObject.SetActive(tab == Summary || tab == JournalTab);
            _evidence.Root.gameObject.SetActive(tab == Evidence);
            _people.Root.gameObject.SetActive(tab == People);
            _reports.Root.gameObject.SetActive(tab == Reports);
            _warrants.Root.gameObject.SetActive(tab == Warrants);
            switch (tab)
            {
                case Evidence:
                    Fill(_evidence, Session.Scene.Inventory, item => item.Id);
                    break;
                case People:
                    Fill(_people, Session.People.All, file => file.Person.Id);
                    break;
                case Reports:
                    Fill(_reports, Session.Lab.Reports, report => report.Id);
                    break;
                case Warrants:
                    Fill(_warrants, Session.Prosecutor.Decisions, decision => decision.Id);
                    break;
                default:
                    _leads.Show(Session.Advisor.Leads.Where(lead => !lead.IsHint || Game.Settings.ShowHints).ToList());
                    break;
            }

            WritePage();
        }

        /// <summary>Shows a list and keeps the line that was open, or opens the first one.</summary>
        private void Fill<T>(SelectionList<T> list, IReadOnlyList<T> items, System.Func<T, string> key)
        {
            int tab = _tabs.Active;
            if (items.Count > 0 && !items.Any(item => key(item) == _selected[tab]))
            {
                _selected[tab] = key(items[0]);
            }

            list.Show(items);
            list.Select(items.Count > 0 ? _selected[tab] : null);
        }

        private void WritePage()
        {
            string id = _selected[_tabs.Active];
            _page.Clear();
            switch (_tabs.Active)
            {
                case Summary:
                    DossierPage.Write(_page, Session);
                    return;
                case Evidence:
                    WriteEvidence(id == null ? null : Session.Scene.FindEvidence(id));
                    break;
                case People:
                    WritePerson(Session.People.Find(id));
                    break;
                case Reports:
                    WriteReport(Session.Lab.Reports.FirstOrDefault(report => report.Id == id));
                    break;
                case Warrants:
                    WriteDecision(Session.Prosecutor.Decisions.FirstOrDefault(decision => decision.Id == id));
                    break;
                default:
                    WriteJournal();
                    break;
            }

            _page.ToTop();
        }

        private void WriteEvidence(EvidenceView item)
        {
            if (item == null)
            {
                _page.Text("صفحات الأدلة فارغة. ابدأ من مسرح الجريمة.", true);
                return;
            }

            _page.Title(item.Name);
            _page.Picture(Kit.Assets.OfEvidence(item.ModelId));
            _page.Text(item.Description);
            _page.Field("النوع", item.NatureLabel);
            _page.Field("مكان العثور", item.LocationName);
            _page.Field("الوقت", When(item.DiscoveredAt));
            if (!item.IsRecord)
            {
                _page.Field("الإجراء", Procedure(item));
            }

            _page.Section("الفحص الأولي");
            _page.Text(item.IsExamined ? item.InspectionNote : "لم يُفحص عن قرب بعد.", !item.IsExamined);
            if (item.Findings.Count > 0)
            {
                _page.Section("ما يثبته حتى الآن");
                foreach (Finding finding in item.Findings)
                {
                    _page.Bullet(finding.Text, StrengthColor(finding.Strength));
                }
            }

            if (item.IsCollected && !item.IsRecord && Game.Mode == GameMode.Field)
            {
                _page.Button("إخراجه من الكيس وفحصه", ButtonLook.Plain, () => Game.InspectFromFile(item));
            }
        }

        private void WritePerson(SuspectFile file)
        {
            PersonView person = file.Person;
            _page.Title(person.Name);
            _page.Picture(Kit.Assets.OfPerson(person));
            _page.Field("العمر", ArabicNumber.Count(person.Age, "سنة", "سنتان", "سنوات", "سنة"));
            _page.Field("المهنة", person.Occupation);
            _page.Field("الصلة بالقضية", person.Relation + (person.IsReporter ? "، مصدر البلاغ" : string.Empty));
            string state = Rows.StateOf(file, Session.Clock);
            if (state.Length > 0)
            {
                _page.Field("الوضع الحالي", state);
            }

            _page.Text(person.Background);
            _page.Section("السجل الأمني");
            _page.Text(person.PoliceRecord);
            _page.Section("الأقوال");
            if (file.Statements.Count == 0)
            {
                _page.Text("لا أقوال مسجلة بعد.", true);
            }

            foreach (StatementView statement in file.Statements)
            {
                string mark = statement.IsRefuted ? Theme.Red.Tag() + " (ثبت عدم صحتها)</color>" : string.Empty;
                _page.Bullet(Theme.PaperDim.Tag() + statement.TopicLabel + ":</color> " + statement.Text + mark, statement.IsRefuted ? Theme.Red : Theme.PaperDim);
            }

            if (file.Findings.Count > 0)
            {
                _page.Section("ما تقوله الأدلة");
                foreach (Finding finding in file.Findings)
                {
                    _page.Bullet(finding.Text, StrengthColor(finding.Strength));
                }
            }
        }

        private void WriteReport(LabReport report)
        {
            if (report == null)
            {
                _page.Text("أرسل عينة من المختبر الجنائي ليصل تقريرها إلى هنا.", true);
                return;
            }

            ReportPage.Write(_page, report, Session.Clock);
            Game.Laboratory.MarkRead(report.Id);
        }

        private void WriteDecision(WarrantDecision decision)
        {
            if (decision == null)
            {
                _page.Text("كل إجراء يمس الحياة الخاصة يحتاج إلى إذن مكتوب: التفتيش، والحسابات البنكية، والاتصالات، والقبض.", true);
            }
            else
            {
                ReportPage.Write(_page, decision);
            }

            if (Game.Mode == GameMode.Field)
            {
                _page.Button("طلب جديد إلى النيابة", ButtonLook.Plain, () => Game.OpenScreen(ScreenKind.Prosecutor));
            }
        }

        private void WriteJournal()
        {
            _page.Title("سجل التحقيق");
            string day = null;
            foreach (JournalEntry entry in Session.Journal.Reverse())
            {
                string date = Session.Clock.Calendar.Date(entry.At);
                if (date != day)
                {
                    day = date;
                    _page.Section(date);
                }

                _page.Text(Theme.PaperDim.Tag() + CaseCalendar.Clock(entry.At) + "</color>  " + entry.Text);
            }
        }

        private static string Procedure(EvidenceView item)
        {
            string text = item.IsPhotographed ? "صُوّر في مكانه" : "لم يُصوّر";
            text += item.IsCollected ? "، ومحرز برقم " + item.SealNumber : "، ولم يُحرّز بعد";
            return item.IsCollected ? text + "، وقيمته أمام المحكمة " + item.Admissibility + "%" : text;
        }

        private static Color StrengthColor(int strength)
        {
            return strength >= 70 ? Theme.Red : strength >= 40 ? Theme.Amber : Theme.PaperDim;
        }

        private string When(GameTime time)
        {
            return Session.Clock.Calendar.Date(time) + "، " + CaseCalendar.Clock(time);
        }
    }
}
