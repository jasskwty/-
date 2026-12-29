using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using CrimeEngine.Gameplay;
using UnityEngine;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>The counter of the laboratory: samples in, reports out, hours in between.</summary>
    public sealed class LaboratoryScreen : ScreenView
    {
        private SelectionList<EvidenceView> _items;
        private ScrollArea _tests;
        private ScrollArea _jobs;
        private SelectionList<LabReport> _reports;
        private PaperPage _page;
        private UiButton _wait;
        private string _selected;

        protected override void Build()
        {
            RectTransform area = BuildFrame("المختبر الجنائي");

            RectTransform right = Kit.Box(area, "Items").Slice(0.7f, 1f, 0f, 0f, 20f);
            Kit.Label(right, "المضبوطات", TextStyle.Heading).Rect().Top(36f);
            _items = new SelectionList<EvidenceView>(Kit, right, "حرّز دليلاً أولاً ثم أحضره إلى هنا.", item => item.Id, item => Rows.Of(Kit, item));
            _items.Root.Fill(0f, 48f, 0f, 0f);
            _items.Picked += item => Select(item.Id);

            RectTransform middle = Kit.Box(area, "Work").Slice(0.4f, 0.7f, 0f, 0f, 20f);
            Kit.Label(middle, "الفحوصات", TextStyle.Heading).Rect().Top(36f);
            _tests = Kit.Scroll(middle, "Tests");
            _tests.Root.anchorMin = new Vector2(0f, 0.52f);
            _tests.Root.anchorMax = Vector2.one;
            _tests.Root.offsetMin = Vector2.zero;
            _tests.Root.offsetMax = new Vector2(0f, -48f);
            RectTransform lower = Kit.Box(middle, "Lower");
            lower.anchorMin = Vector2.zero;
            lower.anchorMax = new Vector2(1f, 0.5f);
            lower.offsetMin = Vector2.zero;
            lower.offsetMax = Vector2.zero;
            Kit.Label(lower, "قيد العمل", TextStyle.Heading).Rect().Top(36f);
            _jobs = Kit.Scroll(lower, "Jobs");
            _jobs.Root.Fill(0f, 48f, 0f, 70f);
            _wait = Kit.Button(lower, "الانتظار حتى النتيجة التالية", ButtonLook.Primary, Wait);
            _wait.Rect().Bottom(56f);

            RectTransform left = Kit.Box(area, "Reports").Slice(0f, 0.4f, 0f, 0f, 20f);
            Kit.Label(left, "التقارير", TextStyle.Heading).Rect().Top(36f);
            _reports = new SelectionList<LabReport>(Kit, left, "لا تقارير بعد.", report => report.Id, report => Rows.Of(report, Game.Laboratory.IsUnread(report.Id)));
            _reports.Root.anchorMin = new Vector2(0f, 1f);
            _reports.Root.anchorMax = Vector2.one;
            _reports.Root.pivot = new Vector2(0.5f, 1f);
            _reports.Root.sizeDelta = new Vector2(0f, 226f);
            _reports.Root.anchoredPosition = new Vector2(0f, -48f);
            _reports.Picked += Read;
            _page = Kit.Paper(left, "Page");
            _page.Sheet.Fill(0f, 290f, 0f, 0f);
        }

        protected override void Refresh()
        {
            var testable = new HashSet<string>(Session.Lab.TestableEvidence);
            List<EvidenceView> items = Session.Scene.Inventory.Where(item => testable.Contains(item.Id)).ToList();
            _items.Show(items);
            if (!items.Any(item => item.Id == _selected))
            {
                _selected = items.Count > 0 ? items[0].Id : null;
            }

            _items.Select(_selected);
            ShowTests();
            ShowJobs();
            ShowReports();
        }

        private void OnEnable()
        {
            if (Game != null)
            {
                Game.Laboratory.Changed += OnChanged;
            }
        }

        private void OnDisable()
        {
            if (Game != null)
            {
                Game.Laboratory.Changed -= OnChanged;
            }
        }

        private void OnChanged()
        {
            if (IsOpen && Session != null)
            {
                Refresh();
            }
        }

        private void Select(string id)
        {
            _selected = id;
            ShowTests();
        }

        private void ShowTests()
        {
            _tests.Content.Clear();
            if (_selected == null)
            {
                Kit.Label(_tests.Content, "لا شيء على الطاولة.", TextStyle.Body, Theme.Dim);
            }
            else
            {
                foreach (LabTestOption option in Session.Lab.OptionsFor(_selected))
                {
                    AddTest(option);
                }
            }

            Kit.Label(_tests.Content, "عينات المضاهاة", TextStyle.Small, Theme.Dim);
            foreach (SuspectFile file in Session.People.All)
            {
                AddSample(file);
            }

            _tests.ToTop();
        }

        private void AddTest(LabTestOption option)
        {
            string evidenceId = _selected;
            UiButton button = Kit.Button(_tests.Content, option.Name + "، " + StateOf(option), ButtonLook.Plain, () => Submit(evidenceId, option.Test));
            button.interactable = option.State == LabTestState.Available;
            button.Label.color = option.State == LabTestState.Available ? Theme.Text : Theme.Dim;
        }

        private string StateOf(LabTestOption option)
        {
            switch (option.State)
            {
                case LabTestState.Available: return CaseCalendar.Duration(Mathf.RoundToInt((float)option.Hours * 60f));
                case LabTestState.Running: return "جاهز " + CaseCalendar.Clock(option.ReadyAt);
                case LabTestState.AwaitingReference: return "بانتظار عينة مضاهاة";
                default: return "صدر تقريره";
            }
        }

        private void AddSample(SuspectFile file)
        {
            string id = file.Person.Id;
            string state = file.HasSamples ? "عينة محفوظة" : file.RefusedSamples ? "تحتاج إلى إذن النيابة" : "طلب عينة طوعية";
            UiButton button = Kit.Button(_tests.Content, file.Person.Name + "، " + state, ButtonLook.Quiet, () => RequestSample(id));
            button.interactable = !file.HasSamples && !file.RefusedSamples;
        }

        private void ShowJobs()
        {
            _jobs.Content.Clear();
            IReadOnlyList<LabJobView> jobs = Session.Lab.Jobs;
            foreach (LabJobView job in jobs)
            {
                RectTransform row = Kit.Column(_jobs.Content, "Job", 6f, 10f);
                Kit.Label(row, job.TestName, TextStyle.Body);
                Kit.Label(row, job.EvidenceName + "، جاهز " + Session.Clock.Calendar.Date(job.ReadyAt) + " " + CaseCalendar.Clock(job.ReadyAt), TextStyle.Caption);
                Kit.Meter(row, Theme.Amber).fillAmount = job.Progress;
            }

            if (jobs.Count == 0)
            {
                Kit.Label(_jobs.Content, "لا فحوصات جارية.", TextStyle.Body, Theme.Dim);
            }

            _wait.interactable = jobs.Count > 0;
        }

        private void ShowReports()
        {
            IReadOnlyList<LabReport> reports = Session.Lab.Reports;
            _reports.Show(reports);
            if (reports.Count == 0)
            {
                _page.Clear();
                _page.Text("تصل التقارير إلى هنا وإلى ملف القضية.", true);
            }
            else if (_reports.Selected.Count == 0)
            {
                Read(reports[0]);
            }
        }

        private void Read(LabReport report)
        {
            _page.Clear();
            ReportPage.Write(_page, report, Session.Clock);
            _page.ToTop();
            _reports.Select(report.Id);
            Game.Laboratory.MarkRead(report.Id);
        }

        private void Submit(string evidenceId, LabTestKind test)
        {
            ActionResult result = Game.Laboratory.Submit(evidenceId, test);
            Game.Notify(result.Success ? NoticeKind.Info : NoticeKind.Warning, "المختبر", result.Message);
        }

        private void RequestSample(string personId)
        {
            ActionResult result = Game.Laboratory.RequestSample(personId);
            Game.Notify(result.Success ? NoticeKind.Success : NoticeKind.Warning, "عينة المضاهاة", result.Message);
        }

        private void Wait()
        {
            int minutes = Game.Laboratory.WaitForNext();
            if (!Session.IsClosed)
            {
                Game.Notify(NoticeKind.Info, null, "الوقت المنقضي: " + CaseCalendar.Duration(minutes) + ".");
            }
        }
    }
}
