using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;
using CrimeEngine.Gameplay;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>What the detective sees while walking: the time, the kit, and what can be done with the thing in front.</summary>
    public sealed class Hud : MonoBehaviour
    {
        private const float SlotSize = 76f;

        private static readonly ToolKind[] Tools =
        {
            ToolKind.Flashlight, ToolKind.UvLight, ToolKind.Magnifier, ToolKind.FingerprintPowder, ToolKind.EvidenceBag, ToolKind.Camera
        };

        private readonly Image[] _slots = new Image[Tools.Length];
        private UiKit _kit;
        private Game _game;
        private CanvasGroup _group;
        private TMP_Text _place;
        private TMP_Text _clock;
        private TMP_Text _left;
        private TMP_Text _tool;
        private TMP_Text _hint;
        private RectTransform _prompt;
        private TMP_Text _promptKey;
        private TMP_Text _promptText;
        private Image _dot;
        private Image _ring;
        private GameObject _viewfinder;
        private int _shownMinute = int.MinValue;
        private bool _shownGamepad;

        public void Create(UiKit kit, Game game)
        {
            _kit = kit;
            _game = game;
            _group = gameObject.AddComponent<CanvasGroup>();
            _group.blocksRaycasts = false;
            _group.alpha = 0f;
            BuildClock();
            BuildCenter();
            BuildBelt();
            _hint = kit.Label(transform, string.Empty, TextStyle.Caption, Theme.Text.WithAlpha(0.6f), TextAlignmentOptions.BottomLeft);
            _hint.Rect().Pin(0f, 0f, new Vector2(40f, 34f), new Vector2(620f, 60f));
            game.Interactor.FocusChanged += UpdatePrompt;
            game.Tools.Changed += UpdateBelt;
            UpdateBelt(ToolKind.None);
            UpdatePrompt();
            WriteHint();
        }

        private void OnDestroy()
        {
            _game.Interactor.FocusChanged -= UpdatePrompt;
            _game.Tools.Changed -= UpdateBelt;
        }

        private void BuildClock()
        {
            Image card = _kit.Panel(transform, "Clock", Theme.Ink.WithAlpha(0.62f));
            card.Rect().Pin(1f, 1f, new Vector2(-40f, -36f), new Vector2(430f, 132f));
            _place = _kit.Label(card.transform, string.Empty, TextStyle.Heading, null, TextAlignmentOptions.Right);
            _place.Rect().Top(44f, 12f, 22f);
            _place.textWrappingMode = TextWrappingModes.NoWrap;
            _place.overflowMode = TextOverflowModes.Ellipsis;
            _clock = _kit.Label(card.transform, string.Empty, TextStyle.Body, Theme.Amber, TextAlignmentOptions.Right);
            _clock.Rect().Top(34f, 54f, 22f);
            _left = _kit.Label(card.transform, string.Empty, TextStyle.Small, Theme.Dim, TextAlignmentOptions.Right);
            _left.Rect().Top(30f, 90f, 22f);
        }

        private void BuildCenter()
        {
            _dot = _kit.Picture(transform, "Dot", _kit.Assets.Find("dot"), Theme.Text.WithAlpha(0.55f));
            _dot.Rect().Pin(0.5f, 0.5f, Vector2.zero, new Vector2(8f, 8f));
            _ring = _kit.Picture(transform, "Attention", _kit.Assets.Find("ring"), Theme.Amber);
            _ring.Rect().Pin(0.5f, 0.5f, Vector2.zero, new Vector2(64f, 64f));
            _ring.type = Image.Type.Filled;
            _ring.fillMethod = Image.FillMethod.Radial360;
            _ring.fillOrigin = (int)Image.Origin360.Top;
            _ring.fillAmount = 0f;

            _prompt = _kit.Box(transform, "Prompt").Pin(0.5f, 0.5f, new Vector2(0f, -78f), new Vector2(640f, 46f));
            Image key = _kit.Panel(_prompt, "Key", Theme.Text);
            key.Rect().Pin(0.5f, 0.5f, new Vector2(0f, 24f), new Vector2(64f, 34f));
            _promptKey = _kit.Label(key.transform, string.Empty, TextStyle.Small, Theme.PaperInk, TextAlignmentOptions.Center);
            _promptKey.Rect().Fill();
            _promptText = _kit.Label(_prompt, string.Empty, TextStyle.Body, null, TextAlignmentOptions.Center);
            _promptText.Rect().Pin(0.5f, 0.5f, new Vector2(0f, -14f), new Vector2(640f, 36f));

            Image frame = _kit.Panel(transform, "Viewfinder", Theme.Text.WithAlpha(0.8f), "viewfinder");
            frame.raycastTarget = false;
            frame.Rect().Fill(300f, 150f, 300f, 150f);
            _viewfinder = frame.gameObject;
        }

        private void BuildBelt()
        {
            RectTransform belt = _kit.Box(transform, "Belt").Pin(0.5f, 0f, new Vector2(0f, 34f), new Vector2((SlotSize + 10f) * Tools.Length, SlotSize));
            for (int i = 0; i < Tools.Length; i++)
            {
                Image slot = _kit.Panel(belt, Tools[i].ToString(), Theme.Ink.WithAlpha(0.62f));

                // Keys on a keyboard run from left to right, so the belt does too.
                slot.Rect().Pin(0f, 0.5f, new Vector2(i * (SlotSize + 10f) + 5f, 0f), new Vector2(SlotSize, SlotSize));
                _kit.Picture(slot.transform, "Icon", _kit.Assets.Find("tool_" + Tools[i]), Theme.Text).Rect().Fill(16f, 16f, 16f, 16f);
                TMP_Text number = _kit.Label(slot.transform, (i + 1).ToString(), TextStyle.Caption, Theme.Dim, TextAlignmentOptions.TopLeft);
                number.Rect().Fill(8f, 4f, 0f, 0f);
                _slots[i] = slot;
            }

            _tool = _kit.Label(transform, string.Empty, TextStyle.Small, Theme.Amber, TextAlignmentOptions.Center);
            _tool.Rect().Pin(0.5f, 0f, new Vector2(0f, 34f + SlotSize + 8f), new Vector2(500f, 32f));
        }

        private void UpdateBelt(ToolKind active)
        {
            for (int i = 0; i < Tools.Length; i++)
            {
                bool isActive = Tools[i] == active;
                _slots[i].color = isActive ? Theme.AmberDark.WithAlpha(0.95f) : Theme.Ink.WithAlpha(0.62f);
            }

            _tool.Write(active == ToolKind.None ? string.Empty : Labels.Of(active));
            _viewfinder.SetActive(active == ToolKind.Camera);
        }

        private void UpdatePrompt()
        {
            Interactable focus = _game.Interactor.Focus;
            _prompt.gameObject.SetActive(focus != null);
            _dot.color = focus != null ? Theme.Amber : Theme.Text.WithAlpha(0.55f);
            if (focus != null)
            {
                _promptKey.Write(_game.Controls.KeyOf(_game.Controls.Interact));
                _promptText.Write(focus.Prompt);
            }
        }

        private void WriteHint()
        {
            GameControls controls = _game.Controls;
            _hint.Write(string.Join("   ", new[]
            {
                controls.KeyOf(controls.CaseFile) + " ملف القضية",
                controls.KeyOf(controls.Board) + " اللوحة",
                controls.KeyOf(controls.Map) + " الخريطة"
            }));
        }

        private void Update()
        {
            bool isVisible = _game.Mode == GameMode.Field && _game.Screen == ScreenKind.None;
            _group.alpha = Mathf.MoveTowards(_group.alpha, isVisible ? 1f : 0f, Time.unscaledDeltaTime * 5f);
            if (_game.Session == null || _group.alpha <= 0f)
            {
                return;
            }

            _ring.fillAmount = _game.CrimeScene.Attention;
            GameTime shown = _game.Time.Shown;
            if (shown.Minutes != _shownMinute)
            {
                _shownMinute = shown.Minutes;
                _place.Write(_game.Session.Scene.Current.Name);
                _clock.Write(_game.Session.Clock.Calendar.Date(shown) + "، " + CaseCalendar.Clock(shown));
                _left.Write("المهلة المتبقية: " + _game.Session.Clock.TimeLeftText);
            }

            if (_shownGamepad != _game.Controls.IsGamepad)
            {
                _shownGamepad = _game.Controls.IsGamepad;
                UpdatePrompt();
                WriteHint();
            }

            if (_game.Interactor.Focus is Openable openable)
            {
                // The same handle opens and closes.
                _promptText.Write(openable.Prompt);
            }
        }
    }
}
