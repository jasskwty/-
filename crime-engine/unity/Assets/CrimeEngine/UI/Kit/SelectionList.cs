using System;
using System.Collections.Generic;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>What one line of a list shows.</summary>
    public struct RowContent
    {
        public Sprite Icon;
        public Color? IconColor;
        public string Title;
        public string Detail;
        public string Badge;
        public Color BadgeColor;
        public bool IsDim;
    }

    /// <summary>A scrolling list of things to choose from, one at a time or several.</summary>
    public sealed class SelectionList<T>
    {
        private const float RowHeight = 58f;

        private readonly UiKit _kit;
        private readonly ScrollArea _scroll;
        private readonly Func<T, string> _key;
        private readonly Func<T, RowContent> _describe;
        private readonly bool _isMultiple;
        private readonly HashSet<string> _selected = new HashSet<string>();
        private readonly Dictionary<string, UiButton> _rows = new Dictionary<string, UiButton>();
        private readonly TMP_Text _empty;

        public SelectionList(UiKit kit, Transform parent, string emptyText, Func<T, string> key, Func<T, RowContent> describe, bool isMultiple = false)
        {
            _kit = kit;
            _key = key;
            _describe = describe;
            _isMultiple = isMultiple;
            _scroll = kit.Scroll(parent, "List");
            _empty = kit.Label(_scroll.Root, emptyText, TextStyle.Body, Theme.Dim, TextAlignmentOptions.Center);
            _empty.Rect().Fill(30f, 0f, 30f, 0f);
        }

        /// <summary>The player chose a line, or took the choice back in a list for several.</summary>
        public event Action<T> Picked;

        public RectTransform Root => _scroll.Root;

        public IReadOnlyCollection<string> Selected => _selected;

        public void Show(IReadOnlyList<T> items)
        {
            _scroll.Content.Clear();
            _rows.Clear();
            var known = new HashSet<string>();
            foreach (T item in items)
            {
                string key = _key(item);
                known.Add(key);
                _rows[key] = CreateRow(item, key);
            }

            _selected.IntersectWith(known);
            _empty.gameObject.SetActive(items.Count == 0);
            Highlight();
        }

        public void Select(string key)
        {
            _selected.Clear();
            if (key != null)
            {
                _selected.Add(key);
            }

            Highlight();
        }

        public bool IsSelected(string key)
        {
            return _selected.Contains(key);
        }

        /// <summary>A row is as tall as its text needs, so nothing the player has to read is cut off.</summary>
        private UiButton CreateRow(T item, string key)
        {
            RowContent content = _describe(item);
            UiButton row = _kit.Button(_scroll.Content, string.Empty, ButtonLook.Plain, () => Pick(item, key));
            row.Label.gameObject.SetActive(false);
            LayoutElement size = row.GetComponent<LayoutElement>();
            size.minHeight = RowHeight;
            size.preferredHeight = -1f;
            UiKit.LineUp(row.Rect(), 14f, 0f).padding = new RectOffset(18, 18, 9, 11);

            bool hasDetail = !string.IsNullOrEmpty(content.Detail);
            if (content.Icon != null)
            {
                float side = hasDetail ? 66f : 40f;
                _kit.Picture(row.transform, "Icon", content.Icon, content.IconColor ?? Color.white).Rect().Prefer(side, side);
            }

            RectTransform lines = _kit.Column(row.transform, "Lines", 0f).Prefer(growWidth: 1f);
            _kit.Label(lines, content.Title, TextStyle.Body, content.IsDim ? Theme.Dim : Theme.Text);
            if (hasDetail)
            {
                _kit.Label(lines, content.Detail, TextStyle.Small, Theme.Dim);
            }

            if (!string.IsNullOrEmpty(content.Badge))
            {
                TMP_Text badge = _kit.Label(row.transform, content.Badge, TextStyle.Small, content.BadgeColor);
                badge.textWrappingMode = TextWrappingModes.NoWrap;
                badge.Rect().Prefer(Mathf.Ceil(badge.preferredWidth) + 2f);
            }

            return row;
        }

        private void Pick(T item, string key)
        {
            if (_isMultiple)
            {
                if (!_selected.Remove(key))
                {
                    _selected.Add(key);
                }
            }
            else
            {
                _selected.Clear();
                _selected.Add(key);
            }

            Highlight();
            Picked?.Invoke(item);
        }

        private void Highlight()
        {
            foreach (KeyValuePair<string, UiButton> row in _rows)
            {
                row.Value.SetChosen(_selected.Contains(row.Key));
            }
        }
    }
}
