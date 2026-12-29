using System;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>A red thread that hangs between two pins, with a soft shadow on the wall behind it.</summary>
    public sealed class ThreadLine : MaskableGraphic, IPointerClickHandler
    {
        private const int Segments = 22;
        private const float ClickDistance = 16f;

        private static readonly Color Shadow = new Color(0f, 0f, 0f, 0.4f);

        private RectTransform _from;
        private RectTransform _to;
        private Vector2 _drawnFrom;
        private Vector2 _drawnTo;
        private float _thickness = 6f;

        public event Action Clicked;

        public void Connect(RectTransform from, RectTransform to)
        {
            _from = from;
            _to = to;
            rectTransform.anchorMin = rectTransform.anchorMax = rectTransform.pivot = new Vector2(0.5f, 0.5f);
            rectTransform.anchoredPosition = Vector2.zero;
            Follow();
        }

        public void SetLook(Color tone, float thickness)
        {
            color = tone;
            _thickness = thickness;
            SetVerticesDirty();
        }

        public void OnPointerClick(PointerEventData eventData)
        {
            Clicked?.Invoke();
        }

        /// <summary>Only the thread itself takes the click, not the rectangle around it.</summary>
        public override bool Raycast(Vector2 sp, Camera eventCamera)
        {
            if (_from == null || _to == null || !base.Raycast(sp, eventCamera))
            {
                return false;
            }

            RectTransformUtility.ScreenPointToLocalPointInRectangle(rectTransform, sp, eventCamera, out Vector2 point);
            Vector2 last = PointAt(0f);
            for (int i = 1; i <= Segments; i++)
            {
                Vector2 next = PointAt(i / (float)Segments);
                if (Distance(point, last, next) < ClickDistance)
                {
                    return true;
                }

                last = next;
            }

            return false;
        }

        protected override void OnPopulateMesh(VertexHelper vh)
        {
            vh.Clear();
            if (_from == null || _to == null)
            {
                return;
            }

            AddStrip(vh, new Vector2(5f, -8f), _thickness * 1.5f, Shadow.WithAlpha(Shadow.a * color.a), Shadow.WithAlpha(0f));
            AddStrip(vh, Vector2.zero, _thickness, Color.Lerp(color, Color.white, 0.18f).WithAlpha(color.a), Color.Lerp(color, Color.black, 0.45f).WithAlpha(color.a));
        }

        private static float Distance(Vector2 point, Vector2 a, Vector2 b)
        {
            Vector2 line = b - a;
            float share = line.sqrMagnitude > 0f ? Mathf.Clamp01(Vector2.Dot(point - a, line) / line.sqrMagnitude) : 0f;
            return Vector2.Distance(point, a + line * share);
        }

        private void LateUpdate()
        {
            if (_from != null && _to != null && (_from.anchoredPosition != _drawnFrom || _to.anchoredPosition != _drawnTo))
            {
                Follow();
            }
        }

        /// <summary>Clicks and clipping look at the rectangle first, so it grows until both ends are inside.</summary>
        private void Follow()
        {
            _drawnFrom = _from.anchoredPosition;
            _drawnTo = _to.anchoredPosition;
            var reach = new Vector2(
                Mathf.Max(Mathf.Abs(_drawnFrom.x), Mathf.Abs(_drawnTo.x)), Mathf.Max(Mathf.Abs(_drawnFrom.y), Mathf.Abs(_drawnTo.y)));
            rectTransform.sizeDelta = reach * 2f + new Vector2(60f, 200f);
            SetVerticesDirty();
        }

        private Vector2 PointAt(float share)
        {
            Vector2 start = _from.anchoredPosition;
            Vector2 end = _to.anchoredPosition;
            float sag = Mathf.Min(70f, Vector2.Distance(start, end) * 0.07f);
            return Vector2.Lerp(start, end, share) + Vector2.down * (sag * 4f * share * (1f - share));
        }

        private void AddStrip(VertexHelper vh, Vector2 offset, float thickness, Color center, Color edge)
        {
            int first = vh.currentVertCount;
            for (int i = 0; i <= Segments; i++)
            {
                float share = i / (float)Segments;
                Vector2 point = PointAt(share) + offset;
                Vector2 along = (PointAt(Mathf.Min(1f, share + 0.02f)) - PointAt(Mathf.Max(0f, share - 0.02f))).normalized;
                Vector2 side = new Vector2(-along.y, along.x) * (thickness * 0.5f);
                vh.AddVert(point + side, edge, Vector4.zero);
                vh.AddVert(point, center, Vector4.zero);
                vh.AddVert(point - side, edge, Vector4.zero);
                if (i > 0)
                {
                    int row = first + i * 3;
                    for (int k = 0; k < 2; k++)
                    {
                        vh.AddTriangle(row - 3 + k, row + k, row + k + 1);
                        vh.AddTriangle(row - 3 + k, row + k + 1, row - 2 + k);
                    }
                }
            }
        }
    }
}
