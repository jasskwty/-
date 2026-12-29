using CrimeEngine.Core.Investigation;
using CrimeEngine.Gameplay;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>The notes beside an item in the hand, and what can be done with it.</summary>
    public sealed class InspectionOverlay : MonoBehaviour
    {
        private Game _game;
        private CanvasGroup _group;
        private TMP_Text _title;
        private TMP_Text _nature;
        private TMP_Text _description;
        private TMP_Text _note;
        private Image _progress;
        private GameObject _search;
        private UiButton _photograph;
        private UiButton _collect;
        private EvidenceView _shown;
        private bool _shownExamined;
        private bool _shownPhotographed;

        public void Create(UiKit kit, Game game)
        {
            _game = game;
            _group = gameObject.AddComponent<CanvasGroup>();
            _group.alpha = 0f;

            Image card = kit.Panel(transform, "Card", Theme.Ink.WithAlpha(0.88f));
            card.Rect().Pin(1f, 0.5f, new Vector2(-56f, 0f), new Vector2(500f, 640f));
            RectTransform column = kit.Column(card.transform, "Text", 12f).Fill(28f, 26f, 28f, 210f);
            _title = kit.Label(column, string.Empty, TextStyle.Heading, Theme.Amber);
            _nature = kit.Label(column, string.Empty, TextStyle.Caption);
            _description = kit.Label(column, string.Empty, TextStyle.Body);
            kit.Divider(column, Theme.Line);
            _note = kit.Label(column, string.Empty, TextStyle.Body, Theme.Text);

            RectTransform search = kit.Column(card.transform, "Search", 8f).Bottom(48f, 156f, 28f);
            kit.Label(search, "أدر القطعة حتى تجد ما تخفيه", TextStyle.Caption);
            _progress = kit.Meter(search, Theme.Amber);
            _search = search.gameObject;

            RectTransform buttons = kit.Column(card.transform, "Buttons", 10f).Bottom(118f, 24f, 28f);
            RectTransform row = kit.Row(buttons, "Procedure", 10f).Prefer(height: 54f);
            _photograph = kit.Button(row, string.Empty, ButtonLook.Plain, game.PhotographInspected);
            _photograph.Rect().Prefer(height: 54f, growWidth: 1f);
            _collect = kit.Button(row, string.Empty, ButtonLook.Primary, game.CollectInspected);
            _collect.Rect().Prefer(height: 54f, growWidth: 1f);
            kit.Button(buttons, "إعادتها إلى مكانها", ButtonLook.Quiet, game.CloseInspection);

            TMP_Text help = kit.Label(transform, "اسحب بالزر الأيسر للتدوير، والعجلة للتقريب", TextStyle.Caption, Theme.Text.WithAlpha(0.7f), TextAlignmentOptions.Bottom);
            help.Rect().Bottom(30f, 30f);
            gameObject.SetActive(true);
        }

        private void Update()
        {
            bool isVisible = _game.Mode == GameMode.Inspecting && _game.Inspection.IsOpen;
            _group.alpha = Mathf.MoveTowards(_group.alpha, isVisible ? 1f : 0f, Time.unscaledDeltaTime * 5f);
            _group.blocksRaycasts = isVisible;
            _group.interactable = isVisible;
            if (!isVisible)
            {
                _shown = null;
                return;
            }

            _progress.fillAmount = _game.Inspection.DetailProgress;
            EvidenceView evidence = _game.Inspection.Evidence;
            if (evidence != _shown || evidence.IsExamined != _shownExamined || evidence.IsPhotographed != _shownPhotographed)
            {
                Show(evidence);
            }
        }

        private void Show(EvidenceView evidence)
        {
            _shown = evidence;
            _shownExamined = evidence.IsExamined;
            _shownPhotographed = evidence.IsPhotographed;
            GameControls controls = _game.Controls;
            _title.Write(evidence.Name);
            _nature.Write(evidence.NatureLabel + (evidence.IsCollected ? "، محرز رقم " + evidence.SealNumber : string.Empty));
            _description.Write(evidence.Description);
            _note.Write(evidence.IsExamined ? evidence.InspectionNote : string.Empty);
            _search.SetActive(!evidence.IsExamined);

            bool isInScene = _game.Inspection.SceneItem != null && !evidence.IsCollected;
            _photograph.gameObject.SetActive(isInScene);
            _collect.gameObject.SetActive(isInScene);
            _photograph.interactable = !evidence.IsPhotographed;
            _photograph.Label.Write(evidence.IsPhotographed ? "موثّق بالصورة" : "تصوير  " + controls.KeyOf(controls.Photograph));
            _collect.Label.Write("تحريز  " + controls.KeyOf(controls.Collect));
        }
    }
}
