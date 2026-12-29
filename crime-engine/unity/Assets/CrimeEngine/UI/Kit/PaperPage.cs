using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>A document: headings, fields and paragraphs on a sheet of paper.</summary>
    public sealed class PaperPage
    {
        private readonly UiKit _kit;
        private readonly ScrollArea _scroll;

        public PaperPage(UiKit kit, RectTransform sheet, ScrollArea scroll)
        {
            _kit = kit;
            _scroll = scroll;
            Sheet = sheet;
        }

        public RectTransform Sheet { get; }

        /// <summary>For elements this class has no method for.</summary>
        public RectTransform Content => _scroll.Content;

        public void Clear()
        {
            _scroll.Content.Clear();
        }

        public void Title(string text)
        {
            _kit.Label(_scroll.Content, text, TextStyle.DocumentTitle);
        }

        public void Section(string text)
        {
            _kit.Box(_scroll.Content, "Space").Prefer(height: 6f);
            _kit.Label(_scroll.Content, text, TextStyle.Document, Theme.Red);
            _kit.Divider(_scroll.Content, Theme.PaperDim.WithAlpha(0.35f));
        }

        public void Text(string text, bool isDim = false)
        {
            if (!string.IsNullOrEmpty(text))
            {
                _kit.Label(_scroll.Content, text, TextStyle.Document, isDim ? Theme.PaperDim : Theme.PaperInk);
            }
        }

        /// <summary>A photograph clipped to the page. Nothing happens when there is none.</summary>
        public void Picture(Sprite sprite)
        {
            if (sprite == null)
            {
                return;
            }

            RectTransform line = _kit.Box(_scroll.Content, "Picture").Prefer(height: 232f);
            Image frame = _kit.Panel(line, "Photo", Color.white, "photo");
            frame.Rect().Pin(1f, 0.5f, new Vector2(-6f, 0f), new Vector2(232f, 224f));
            _kit.Picture(frame.transform, "Image", sprite, Color.white).Rect().Fill(12f, 12f, 12f, 12f);
        }

        /// <summary>A name and its value on one line.</summary>
        public void Field(string name, string value)
        {
            Text(Theme.PaperDim.Tag() + name + ":</color> " + value);
        }

        /// <summary>A dot and a line, with a coloured dot for its weight.</summary>
        public void Bullet(string text, Color color)
        {
            RectTransform row = _kit.Row(_scroll.Content, "Bullet", 12f);
            row.GetComponent<HorizontalLayoutGroup>().childAlignment = TextAnchor.UpperRight;
            RectTransform margin = _kit.Box(row, "Margin").Prefer(12f, 34f);
            _kit.Picture(margin, "Dot", _kit.Assets.Find("dot"), color).Rect().Pin(0.5f, 0.5f, new Vector2(0f, -3f), new Vector2(12f, 12f));
            _kit.Label(row, text, TextStyle.Document).Rect().Prefer(growWidth: 1f);
        }

        /// <summary>A rubber stamp across the corner of the page.</summary>
        public void Stamp(string text, Color color)
        {
            RectTransform line = _kit.Box(_scroll.Content, "Stamp").Prefer(height: 106f);
            Image frame = _kit.Panel(line, "Frame", color, "frame");
            frame.Rect().Pin(0f, 0.5f, new Vector2(24f, 0f), new Vector2(270f, 66f));
            frame.transform.localRotation = Quaternion.Euler(0f, 0f, 5f);
            _kit.Label(frame.transform, text, TextStyle.Heading, color, TextAlignmentOptions.Center).Rect().Fill();
        }

        public UiButton Button(string text, ButtonLook look, System.Action clicked)
        {
            UiButton button = _kit.Button(_scroll.Content, text, look, clicked);
            button.Rect().Prefer(height: 56f);
            return button;
        }

        public void ToTop()
        {
            _scroll.ToTop();
        }
    }
}
