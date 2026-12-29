using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Investigation;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>Chooses who sits down on the other side of the table.</summary>
    public sealed class SummonsScreen : ScreenView
    {
        private SelectionList<SuspectFile> _list;
        private PaperPage _page;
        private UiButton _summon;
        private TMP_Text _state;
        private string _selected;

        protected override void Build()
        {
            RectTransform area = BuildFrame("استدعاء للمقابلة");
            RectTransform side = Kit.Box(area, "Side").Slice(0.6f, 1f, 0f, 0f, 24f);
            _list = new SelectionList<SuspectFile>(Kit, side, string.Empty, file => file.Person.Id, file => Rows.Of(Kit, file));
            _list.Root.Fill(0f, 0f, 0f, 170f);
            _list.Picked += file => Select(file.Person.Id);

            Image card = Kit.Panel(side, "Card", Theme.Panel);
            card.Rect().Bottom(156f);
            _state = Kit.Label(card.transform, string.Empty, TextStyle.Small, Theme.Dim, TextAlignmentOptions.TopRight);
            _state.Rect().Fill(22f, 14f, 22f, 78f);
            _summon = Kit.Button(card.transform, "استدعاء", ButtonLook.Primary, () => Game.Interrogate(_selected));
            _summon.Rect().Bottom(54f, 16f, 22f);

            _page = Kit.Paper(area, "Page");
            _page.Sheet.Slice(0f, 0.6f, 0f, 0f, 24f);
        }

        protected override void Refresh()
        {
            IReadOnlyList<SuspectFile> people = Session.People.All;
            _list.Show(people);
            Select(people.Any(file => file.Person.Id == _selected) ? _selected : people[0].Person.Id);
        }

        private void Select(string id)
        {
            _selected = id;
            _list.Select(id);
            SuspectFile file = Session.People.Find(id);
            ActionResult allowed = Session.Interrogation.CanMeet(id);
            _summon.interactable = allowed.Success;
            _state.Write(!allowed.Success ? allowed.Message
                : file.InCustody ? "رهن التوقيف. الإحضار من غرفة الحجز يأخذ خمس دقائق."
                : "يستغرق الحضور نحو أربعين دقيقة.");
            WritePage(file);
        }

        /// <summary>What to have in mind before the first question.</summary>
        private void WritePage(SuspectFile file)
        {
            _page.Clear();
            _page.Title(file.Person.Name);
            _page.Picture(Kit.Assets.OfPerson(file.Person));
            _page.Field("الصلة بالقضية", file.Person.Relation);
            string state = Rows.StateOf(file, Session.Clock);
            if (state.Length > 0)
            {
                _page.Field("الوضع الحالي", state);
            }

            _page.Section("الأقوال المسجلة");
            if (file.Statements.Count == 0)
            {
                _page.Text("لا أقوال مسجلة بعد. ابدأ بمكان الوجود وقت الواقعة.", true);
            }

            foreach (StatementView statement in file.Statements)
            {
                string text = Theme.PaperDim.Tag() + statement.TopicLabel + ":</color> " + statement.Text;
                _page.Bullet(text, statement.IsRefuted ? Theme.Red : Theme.PaperDim);
            }

            if (file.Findings.Count > 0)
            {
                _page.Section("ما تقوله الأدلة");
                foreach (Finding finding in file.Findings)
                {
                    _page.Bullet(finding.Text, Theme.Amber);
                }
            }

            _page.ToTop();
        }
    }
}
