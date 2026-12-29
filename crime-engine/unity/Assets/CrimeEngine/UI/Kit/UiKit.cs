using System;
using CrimeEngine.Audio;
using CrimeEngine.Gameplay;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    public enum ButtonLook
    {
        /// <summary>The usual dark button.</summary>
        Plain,

        /// <summary>The one step the screen is about.</summary>
        Primary,

        /// <summary>Something that cannot be taken back.</summary>
        Danger,

        /// <summary>Only the text, for tabs and small actions.</summary>
        Quiet
    }

    /// <summary>
    /// Makes every element of the interface. Screens describe what they contain, and this class decides how it looks.
    /// Rows run from right to left.
    /// </summary>
    public sealed class UiKit
    {
        private readonly SoundPlayer _sound;
        private readonly Game _game;

        public UiKit(InterfaceAssets assets, Game game)
        {
            Assets = assets;
            _game = game;
            _sound = game.Sound;
        }

        public InterfaceAssets Assets { get; }

        public RectTransform Box(Transform parent, string name)
        {
            var item = new GameObject(name, typeof(RectTransform)) { layer = parent.gameObject.layer };
            item.transform.SetParent(parent, false);
            return (RectTransform)item.transform;
        }

        /// <summary>A coloured rectangle. Without a sprite its corners are square.</summary>
        public Image Panel(Transform parent, string name, Color color, string sprite = "panel")
        {
            Image image = Box(parent, name).gameObject.AddComponent<Image>();
            image.color = color;
            if (sprite != null)
            {
                image.sprite = Assets.Find(sprite);
                image.type = Image.Type.Sliced;
            }

            return image;
        }

        public Image Picture(Transform parent, string name, Sprite sprite, Color color)
        {
            Image image = Box(parent, name).gameObject.AddComponent<Image>();
            image.sprite = sprite;
            image.color = sprite != null ? color : Theme.Clear;
            image.preserveAspect = true;
            image.raycastTarget = false;
            return image;
        }

        public TMP_Text Label(Transform parent, string text, TextStyle style, Color? color = null, TextAlignmentOptions alignment = TextAlignmentOptions.TopRight)
        {
            TextMeshProUGUI label = Box(parent, "Label").gameObject.AddComponent<TextMeshProUGUI>();
            label.font = Theme.IsDocument(style) ? Assets.documentFont : Theme.IsBold(style) ? Assets.boldFont : Assets.textFont;
            label.fontSize = Theme.SizeOf(style);
            label.color = color ?? Theme.ColorOf(style);
            label.alignment = alignment;
            label.lineSpacing = Theme.IsDocument(style) ? 14f : 4f;
            label.raycastTarget = false;
            label.Write(text);
            return label;
        }

        /// <summary>Stacks its children from top to bottom and gives them the full width.</summary>
        public RectTransform Column(Transform parent, string name, float gap = Theme.Gap, float padding = 0f)
        {
            RectTransform rect = Box(parent, name);
            Arrange(rect.gameObject.AddComponent<VerticalLayoutGroup>(), gap, padding);
            return rect;
        }

        /// <summary>Lines its children up from right to left.</summary>
        public RectTransform Row(Transform parent, string name, float gap = Theme.Gap, float padding = 0f)
        {
            RectTransform rect = Box(parent, name);
            LineUp(rect, gap, padding);
            return rect;
        }

        /// <summary>Makes an existing element line its children up from right to left.</summary>
        public static HorizontalLayoutGroup LineUp(RectTransform rect, float gap, float padding)
        {
            HorizontalLayoutGroup group = rect.gameObject.AddComponent<HorizontalLayoutGroup>();
            Arrange(group, gap, padding);
            group.reverseArrangement = true;
            group.childAlignment = TextAnchor.MiddleRight;
            return group;
        }

        /// <summary>Lets an element that arranges its children become as tall as they need.</summary>
        public static void FitHeight(RectTransform rect)
        {
            ContentSizeFitter fitter = rect.gameObject.AddComponent<ContentSizeFitter>();
            fitter.verticalFit = ContentSizeFitter.FitMode.PreferredSize;
        }

        public UiButton Button(Transform parent, string text, ButtonLook look, Action clicked)
        {
            Image face = Panel(parent, "Button " + text, Color.white);
            TMP_Text label = Label(face.transform, text, look == ButtonLook.Primary || look == ButtonLook.Danger ? TextStyle.Heading : TextStyle.Body, null, TextAlignmentOptions.Center);
            label.fontSize = Theme.SizeOf(TextStyle.Body);
            label.Rect().Fill(16f, 4f, 16f, 4f);
            label.textWrappingMode = TextWrappingModes.NoWrap;
            label.overflowMode = TextOverflowModes.Ellipsis;
            face.Rect().Prefer(height: 54f);
            UiButton button = face.gameObject.AddComponent<UiButton>();
            switch (look)
            {
                case ButtonLook.Primary:
                    label.color = Theme.PaperInk;
                    button.Setup(_sound, face, label, Theme.Amber, Color.Lerp(Theme.Amber, Color.white, 0.25f), Theme.Amber, clicked);
                    break;
                case ButtonLook.Danger:
                    button.Setup(_sound, face, label, Theme.Red, Color.Lerp(Theme.Red, Color.white, 0.18f), Theme.Red, clicked);
                    break;
                case ButtonLook.Quiet:
                    button.Setup(_sound, face, label, Theme.Clear, Theme.Raised, Theme.AmberDark, clicked);
                    break;
                default:
                    button.Setup(_sound, face, label, Theme.Raised, Theme.Hover, Theme.AmberDark, clicked);
                    break;
            }

            return button;
        }

        /// <summary>A list that scrolls. Children go into <see cref="ScrollArea.Content"/>.</summary>
        public ScrollArea Scroll(Transform parent, string name, float gap = 8f, float padding = 0f)
        {
            RectTransform outer = Box(parent, name);
            RectTransform viewport = Box(outer, "Viewport").Fill(14f);
            viewport.gameObject.AddComponent<RectMask2D>();

            // Something has to catch the wheel between two rows.
            Image catcher = viewport.gameObject.AddComponent<Image>();
            catcher.color = Theme.Clear;

            RectTransform content = Column(viewport, "Content", gap, padding);
            content.anchorMin = new Vector2(0f, 1f);
            content.anchorMax = new Vector2(1f, 1f);
            content.pivot = new Vector2(0.5f, 1f);
            content.sizeDelta = Vector2.zero;
            content.anchoredPosition = Vector2.zero;
            FitHeight(content);

            Image track = Panel(outer, "Scrollbar", Theme.Raised.WithAlpha(0.5f));
            RectTransform trackRect = track.Rect();
            trackRect.anchorMin = Vector2.zero;
            trackRect.anchorMax = new Vector2(0f, 1f);
            trackRect.pivot = new Vector2(0f, 0.5f);
            trackRect.sizeDelta = new Vector2(6f, 0f);
            trackRect.anchoredPosition = Vector2.zero;
            Image handle = Panel(track.transform, "Handle", Theme.Line);
            handle.Rect().Fill();
            Scrollbar bar = track.gameObject.AddComponent<Scrollbar>();
            bar.handleRect = handle.Rect();
            bar.targetGraphic = handle;
            bar.direction = Scrollbar.Direction.BottomToTop;

            ScrollRect scroll = outer.gameObject.AddComponent<ScrollRect>();
            scroll.viewport = viewport;
            scroll.content = content;
            scroll.horizontal = false;
            scroll.scrollSensitivity = 42f;
            scroll.movementType = ScrollRect.MovementType.Clamped;
            scroll.verticalScrollbar = bar;
            scroll.verticalScrollbarVisibility = ScrollRect.ScrollbarVisibility.AutoHide;
            return new ScrollArea(outer, content, scroll);
        }

        /// <summary>A sheet of paper that scrolls.</summary>
        public PaperPage Paper(Transform parent, string name)
        {
            Image sheet = Panel(parent, name, Theme.Paper, "paper");
            ScrollArea scroll = Scroll(sheet.transform, "Page", 12f);
            scroll.Root.Fill(22f, 34f, 48f, 30f);
            return new PaperPage(this, sheet.Rect(), scroll);
        }

        public ArabicInput Input(Transform parent, string hint, bool isMultiline, int limit)
        {
            Image box = Panel(parent, "Input", Theme.Raised);
            RectTransform viewport = Box(box.transform, "Viewport").Fill(18f, 12f, 18f, 12f);
            viewport.gameObject.AddComponent<RectMask2D>();
            TextAlignmentOptions alignment = isMultiline ? TextAlignmentOptions.TopRight : TextAlignmentOptions.Right;
            TMP_Text raw = Label(viewport, string.Empty, TextStyle.Body, Theme.Clear, alignment);
            raw.Rect().Fill();
            raw.textPreprocessor = null;
            raw.isRightToLeftText = false;
            TMP_Text shown = Label(viewport, string.Empty, TextStyle.Body, null, alignment);
            shown.Rect().Fill();
            TMP_Text placeholder = Label(viewport, hint, TextStyle.Body, Theme.Dim, alignment);
            placeholder.Rect().Fill();

            TMP_InputField field = box.gameObject.AddComponent<TMP_InputField>();
            field.targetGraphic = box;
            field.textViewport = viewport;
            field.textComponent = raw;
            field.lineType = isMultiline ? TMP_InputField.LineType.MultiLineNewline : TMP_InputField.LineType.SingleLine;
            field.characterLimit = limit;
            field.richText = false;
            field.customCaretColor = true;
            field.caretColor = Theme.Clear;
            field.selectionColor = Theme.Clear;
            ArabicInput input = box.gameObject.AddComponent<ArabicInput>();
            input.Setup(_game, field, shown, placeholder);
            return input;
        }

        /// <summary>A thin line between two parts of a column.</summary>
        public void Divider(Transform parent, Color color)
        {
            Panel(parent, "Divider", color, null).Rect().Prefer(height: 2f);
        }

        /// <summary>A bar that fills up from right to left. The returned image carries the amount.</summary>
        public Image Meter(Transform parent, Color color, float height = 8f)
        {
            Image track = Panel(parent, "Meter", Theme.Line.WithAlpha(0.6f));
            track.Rect().Prefer(height: height);
            Image bar = Panel(track.transform, "Bar", color);
            bar.Rect().Fill();
            bar.type = Image.Type.Filled;
            bar.fillMethod = Image.FillMethod.Horizontal;
            bar.fillOrigin = (int)Image.OriginHorizontal.Right;
            return bar;
        }

        private static void Arrange(HorizontalOrVerticalLayoutGroup group, float gap, float padding)
        {
            int inset = Mathf.RoundToInt(padding);
            group.padding = new RectOffset(inset, inset, inset, inset);
            group.spacing = gap;
            group.childControlWidth = true;
            group.childControlHeight = true;
            group.childForceExpandWidth = group is VerticalLayoutGroup;
            group.childForceExpandHeight = false;
            group.childAlignment = TextAnchor.UpperRight;
        }
    }

    /// <summary>The parts of a scrolling list.</summary>
    public sealed class ScrollArea
    {
        private readonly ScrollRect _scroll;

        public ScrollArea(RectTransform root, RectTransform content, ScrollRect scroll)
        {
            Root = root;
            Content = content;
            _scroll = scroll;
        }

        public RectTransform Root { get; }

        public RectTransform Content { get; }

        public void ToTop()
        {
            LayoutRebuilder.ForceRebuildLayoutImmediate(Content);
            _scroll.verticalNormalizedPosition = 1f;
        }

        public void ToBottom()
        {
            LayoutRebuilder.ForceRebuildLayoutImmediate(Content);
            _scroll.verticalNormalizedPosition = 0f;
        }
    }
}
