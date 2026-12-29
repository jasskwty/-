using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using TMPro;
using UnityEngine;

namespace CrimeEngine.UI
{
    /// <summary>The last step. It names who, why and how, and the court sees nothing else.</summary>
    public sealed class IndictmentScreen : ScreenView
    {
        private SelectionList<SuspectFile> _accused;
        private SelectionList<MotiveKind> _motives;
        private SelectionList<MethodKind> _methods;
        private SelectionList<Exhibit> _exhibits;
        private TMP_Text _hint;
        private UiButton _submit;
        private bool _isConfirming;

        protected override void Build()
        {
            RectTransform area = BuildFrame("لائحة الاتهام");
            RectTransform people = AddColumn(area, "المتهمون", 0.74f, 1f);
            _accused = new SelectionList<SuspectFile>(Kit, people, string.Empty, file => file.Person.Id, file => Rows.Of(Kit, file), true);
            RectTransform motive = AddColumn(area, "الدافع", 0.54f, 0.74f);
            _motives = new SelectionList<MotiveKind>(Kit, motive, string.Empty, value => value.ToString(), value => new RowContent { Title = Labels.Of(value) });
            RectTransform method = AddColumn(area, "وسيلة التنفيذ", 0.34f, 0.54f);
            _methods = new SelectionList<MethodKind>(Kit, method, string.Empty, value => value.ToString(), value => new RowContent { Title = Labels.Of(value) });
            RectTransform exhibits = AddColumn(area, "الأدلة المرفقة", 0f, 0.34f);
            _exhibits = new SelectionList<Exhibit>(Kit, exhibits, "لا أدلة في الملف.", exhibit => exhibit.Id, Describe, true);
            _accused.Root.Fill(0f, 48f, 0f, 0f);
            _motives.Root.Fill(0f, 48f, 0f, 0f);
            _methods.Root.Fill(0f, 48f, 0f, 0f);
            _exhibits.Root.Fill(0f, 48f, 0f, 0f);
            _accused.Picked += _ => UpdateSubmit();
            _motives.Picked += _ => UpdateSubmit();
            _methods.Picked += _ => UpdateSubmit();
            _exhibits.Picked += _ => UpdateSubmit();

            _hint = Kit.Label(area, string.Empty, TextStyle.Body, Theme.Dim, TextAlignmentOptions.Right);
            _hint.Rect().Bottom(62f).offsetMin = new Vector2(480f, 0f);
            _submit = Kit.Button(area, string.Empty, ButtonLook.Danger, Submit);
            _submit.Rect().Pin(0f, 0f, Vector2.zero, new Vector2(450f, 62f));
        }

        protected override void Refresh()
        {
            _accused.Show(Session.People.All);
            _motives.Show(Session.Court.Motives);
            _methods.Show(Session.Court.Methods);
            _exhibits.Show(Session.Prosecutor.Exhibits);
            UpdateSubmit();
        }

        private RectTransform AddColumn(RectTransform area, string title, float from, float to)
        {
            RectTransform column = Kit.Box(area, title).Slice(from, to, 0f, 84f, 20f);
            Kit.Label(column, title, TextStyle.Heading).Rect().Top(36f);
            return column;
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

        private void UpdateSubmit()
        {
            _isConfirming = false;
            bool isComplete = _accused.Selected.Count > 0 && _motives.Selected.Count > 0 && _methods.Selected.Count > 0;
            _submit.interactable = isComplete;
            _submit.Label.Write("تقديم اللائحة إلى المحكمة");
            _hint.Write(!isComplete ? "اختر متهماً ودافعاً ووسيلة. المحكمة لا ترى إلا ما ترفقه هنا."
                : _exhibits.Selected.Count == 0 ? "اللائحة بلا أدلة. ستنتهي بالبراءة."
                : "عدد الأدلة المرفقة: " + _exhibits.Selected.Count + ".");
        }

        private void Submit()
        {
            if (!_isConfirming)
            {
                _isConfirming = true;
                _submit.Label.Write("تأكيد: يُغلق الملف نهائياً");
                return;
            }

            MotiveKind motive = Session.Court.Motives.First(value => _motives.IsSelected(value.ToString()));
            MethodKind method = Session.Court.Methods.First(value => _methods.IsSelected(value.ToString()));
            Game.Indict(new Indictment
            {
                AccusedIds = _accused.Selected.ToList(),
                Motive = motive,
                Method = method,
                EvidenceIds = _exhibits.Selected.ToList()
            });
        }
    }
}
