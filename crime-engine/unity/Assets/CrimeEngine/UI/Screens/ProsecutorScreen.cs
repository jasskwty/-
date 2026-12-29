using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using CrimeEngine.Gameplay;
using TMPro;
using UnityEngine;

namespace CrimeEngine.UI
{
    /// <summary>A request to the prosecutor: which step, against whom, on what grounds.</summary>
    public sealed class ProsecutorScreen : ScreenView
    {
        private static readonly WarrantKind[] Kinds = (WarrantKind[])Enum.GetValues(typeof(WarrantKind));

        private SelectionList<WarrantKind> _kinds;
        private SelectionList<ProsecutorSystem.Target> _targets;
        private SelectionList<Exhibit> _exhibits;
        private ArabicInput _rationale;
        private UiButton _submit;
        private TMP_Text _hint;
        private RectTransform _form;
        private RectTransform _answer;
        private PaperPage _letter;
        private WarrantKind _kind;

        protected override void Build()
        {
            RectTransform area = BuildFrame("طلب إلى النيابة العامة");

            RectTransform right = Kit.Box(area, "Request").Slice(0.7f, 1f, 0f, 0f, 20f);
            Kit.Label(right, "الإجراء المطلوب", TextStyle.Heading).Rect().Top(36f);
            _kinds = new SelectionList<WarrantKind>(Kit, right, string.Empty, kind => kind.ToString(), Describe);
            Place(_kinds.Root, 0.4f, 1f, 48f, 0f);
            _kinds.Picked += ChooseKind;
            RectTransform lower = Kit.Box(right, "Targets");
            Place(lower, 0f, 0.4f, 14f, 0f);
            Kit.Label(lower, "بحق", TextStyle.Heading).Rect().Top(36f);
            _targets = new SelectionList<ProsecutorSystem.Target>(Kit, lower, "لا مكان مغلقاً ينطبق عليه هذا الإجراء.", KeyOf, target => new RowContent { Title = target.Name });
            _targets.Root.Fill(0f, 48f, 0f, 0f);
            _targets.Picked += _ => UpdateSubmit();

            RectTransform middle = Kit.Box(area, "Exhibits").Slice(0.36f, 0.7f, 0f, 0f, 20f);
            Kit.Label(middle, "المرفقات", TextStyle.Heading).Rect().Top(36f);
            _exhibits = new SelectionList<Exhibit>(Kit, middle, "لا شيء في الملف يصلح سنداً بعد. افحص الأدلة أولاً.", exhibit => exhibit.Id, Describe, true);
            _exhibits.Root.Fill(0f, 48f, 0f, 0f);
            _exhibits.Picked += _ => UpdateSubmit();

            RectTransform left = Kit.Box(area, "Text").Slice(0f, 0.36f, 0f, 0f, 20f);
            _form = Kit.Box(left, "Form").Fill();
            Kit.Label(_form, "أسباب الطلب", TextStyle.Heading).Rect().Top(36f);
            _rationale = Kit.Input(_form, "ماذا تتوقع أن تجد، وما الذي يربطه بالواقعة؟", true, 900);
            ((RectTransform)_rationale.transform).Fill(0f, 48f, 0f, 190f);
            _rationale.Changed += _ => UpdateSubmit();
            _hint = Kit.Label(_form, string.Empty, TextStyle.Small, Theme.Dim, TextAlignmentOptions.TopRight);
            _hint.Rect().Bottom(96f, 78f);
            _submit = Kit.Button(_form, "تقديم الطلب", ButtonLook.Primary, () => Game.Watch(SubmitAsync()));
            _submit.Rect().Bottom(62f);

            _answer = Kit.Box(left, "Answer").Fill();
            _letter = Kit.Paper(_answer, "Letter");
            _letter.Sheet.Fill(0f, 0f, 0f, 76f);
            Kit.Button(_answer, "طلب آخر", ButtonLook.Plain, ShowForm).Rect().Bottom(62f);
        }

        protected override void Refresh()
        {
            _kinds.Show(Kinds);
            _kinds.Select(_kind.ToString());
            _exhibits.Show(Session.Prosecutor.Exhibits);
            ShowTargets();
            ShowForm();
        }

        private static void Place(RectTransform rect, float from, float to, float top, float bottom)
        {
            rect.anchorMin = new Vector2(0f, from);
            rect.anchorMax = new Vector2(1f, to);
            rect.offsetMin = new Vector2(0f, bottom);
            rect.offsetMax = new Vector2(0f, -top);
        }

        private static string KeyOf(ProsecutorSystem.Target target)
        {
            return target.Id ?? "scene";
        }

        private static RowContent Describe(WarrantKind kind)
        {
            return new RowContent { Title = Labels.Of(kind) };
        }

        private RowContent Describe(Exhibit exhibit)
        {
            return new RowContent
            {
                Icon = exhibit.IsTestimony ? null : Kit.Assets.OfEvidence(Session.Scene.FindEvidence(exhibit.Id).ModelId),
                Title = exhibit.Title,
                Detail = exhibit.Detail
            };
        }

        private void ChooseKind(WarrantKind kind)
        {
            _kind = kind;
            ShowTargets();
            UpdateSubmit();
        }

        private void ShowTargets()
        {
            IReadOnlyList<ProsecutorSystem.Target> targets = Game.Prosecutor.TargetsFor(_kind);
            _targets.Show(targets);
            if (_targets.Selected.Count == 0 && targets.Count == 1)
            {
                _targets.Select(KeyOf(targets[0]));
            }
        }

        private void ShowForm()
        {
            _form.gameObject.SetActive(true);
            _answer.gameObject.SetActive(false);
            UpdateSubmit();
        }

        private void UpdateSubmit()
        {
            bool hasTarget = _targets.Selected.Count > 0;
            bool isGranted = hasTarget && Session.Prosecutor.IsGranted(_kind, TargetId());
            string doubt = ArgumentRules.FindDoubt(_rationale.Text);
            _submit.interactable = hasTarget && !isGranted && !Game.Prosecutor.IsReviewing;
            _submit.Label.Write(Game.Prosecutor.IsReviewing ? "الطلب على مكتب وكيل النيابة" : "تقديم الطلب");
            if (isGranted)
            {
                _hint.Write("صدر هذا الإذن من قبل.");
            }
            else if (doubt != null)
            {
                _hint.Write("عبارة «" + doubt + "» تصف شكاً لا قرينة. لن تساعد الطلب.");
            }
            else
            {
                string attached = _exhibits.Selected.Count == 0
                    ? "لا مرفقات. الشكوك وحدها لا تكفي."
                    : "عدد المرفقات: " + _exhibits.Selected.Count + ".";
                _hint.Write(attached + "\nيستغرق الرد " + CaseCalendar.Duration(Session.Prosecutor.ReviewMinutes) + ".");
            }
        }

        private string TargetId()
        {
            string key = _targets.Selected.First();
            return key == "scene" ? null : key;
        }

        private async Task SubmitAsync()
        {
            var request = new WarrantRequest { Kind = _kind, TargetId = TargetId(), Rationale = _rationale.Text };
            foreach (Exhibit exhibit in Session.Prosecutor.Exhibits.Where(exhibit => _exhibits.IsSelected(exhibit.Id)))
            {
                (exhibit.IsTestimony ? request.StatementIds : request.EvidenceIds).Add(exhibit.Id);
            }

            Task<WarrantDecision> review = Game.Prosecutor.SubmitAsync(request, destroyCancellationToken);
            UpdateSubmit();
            WarrantDecision decision = await review;
            if (decision == null || Session == null)
            {
                return;
            }

            _letter.Clear();
            ReportPage.Write(_letter, decision);
            _letter.ToTop();
            _form.gameObject.SetActive(false);
            _answer.gameObject.SetActive(true);
            _rationale.Text = string.Empty;
            _exhibits.Select(null);
            _exhibits.Show(Session.Prosecutor.Exhibits);
            ShowTargets();
        }
    }
}
