using CrimeEngine.Core.Text;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>Short names for the placements the interface uses.</summary>
    internal static class RectTools
    {
        private sealed class Shaper : ITextPreprocessor
        {
            public static readonly Shaper Shared = new Shaper();

            public string PreprocessText(string text)
            {
                return ArabicShaper.Shape(text);
            }
        }

        /// <summary>Fills the parent, minus the given margins.</summary>
        public static RectTransform Fill(this RectTransform rect, float left = 0f, float top = 0f, float right = 0f, float bottom = 0f)
        {
            rect.anchorMin = Vector2.zero;
            rect.anchorMax = Vector2.one;
            rect.pivot = new Vector2(0.5f, 0.5f);
            rect.offsetMin = new Vector2(left, bottom);
            rect.offsetMax = new Vector2(-right, -top);
            return rect;
        }

        /// <summary>Fixes the same point of the element and of its parent to each other.</summary>
        /// <param name="rect">The element.</param>
        /// <param name="x">0 is the left edge, 1 the right one.</param>
        /// <param name="y">0 is the bottom, 1 the top.</param>
        /// <param name="offset">Distance from that point.</param>
        /// <param name="size">Width and height.</param>
        public static RectTransform Pin(this RectTransform rect, float x, float y, Vector2 offset, Vector2 size)
        {
            var point = new Vector2(x, y);
            rect.anchorMin = point;
            rect.anchorMax = point;
            rect.pivot = point;
            rect.sizeDelta = size;
            rect.anchoredPosition = offset;
            return rect;
        }

        /// <summary>Takes a share of the width of the parent and all of its height.</summary>
        public static RectTransform Slice(this RectTransform rect, float from, float to, float top = 0f, float bottom = 0f, float gap = 0f)
        {
            rect.anchorMin = new Vector2(from, 0f);
            rect.anchorMax = new Vector2(to, 1f);
            rect.pivot = new Vector2(0.5f, 0.5f);
            rect.offsetMin = new Vector2(from > 0f ? gap * 0.5f : 0f, bottom);
            rect.offsetMax = new Vector2(to < 1f ? -gap * 0.5f : 0f, -top);
            return rect;
        }

        /// <summary>A bar of fixed height along the top edge.</summary>
        public static RectTransform Top(this RectTransform rect, float height, float offset = 0f, float side = 0f)
        {
            rect.anchorMin = new Vector2(0f, 1f);
            rect.anchorMax = new Vector2(1f, 1f);
            rect.pivot = new Vector2(0.5f, 1f);
            rect.sizeDelta = new Vector2(-side * 2f, height);
            rect.anchoredPosition = new Vector2(0f, -offset);
            return rect;
        }

        /// <summary>A bar of fixed height along the bottom edge.</summary>
        public static RectTransform Bottom(this RectTransform rect, float height, float offset = 0f, float side = 0f)
        {
            rect.anchorMin = new Vector2(0f, 0f);
            rect.anchorMax = new Vector2(1f, 0f);
            rect.pivot = new Vector2(0.5f, 0f);
            rect.sizeDelta = new Vector2(-side * 2f, height);
            rect.anchoredPosition = new Vector2(0f, offset);
            return rect;
        }

        /// <summary>Size inside a row or a column. Negative values leave that side to the content.</summary>
        public static RectTransform Prefer(this RectTransform rect, float width = -1f, float height = -1f, float growWidth = -1f, float growHeight = -1f)
        {
            if (!rect.TryGetComponent(out LayoutElement element))
            {
                element = rect.gameObject.AddComponent<LayoutElement>();
            }

            element.minWidth = width;
            element.preferredWidth = width;
            element.minHeight = height;
            element.preferredHeight = height;
            element.flexibleWidth = growWidth;
            element.flexibleHeight = growHeight;
            return rect;
        }

        public static RectTransform Rect(this Component component)
        {
            return (RectTransform)component.transform;
        }

        /// <summary>Shows Arabic or Latin text with the right letter shapes and direction.</summary>
        public static void Write(this TMP_Text label, string text)
        {
            label.textPreprocessor = Shaper.Shared;
            label.isRightToLeftText = ArabicShaper.ContainsArabic(text);
            label.text = text ?? string.Empty;
        }

        public static void Clear(this Transform parent)
        {
            for (int i = parent.childCount - 1; i >= 0; i--)
            {
                GameObject child = parent.GetChild(i).gameObject;
                child.transform.SetParent(null, false);
                Object.Destroy(child);
            }
        }
    }
}
