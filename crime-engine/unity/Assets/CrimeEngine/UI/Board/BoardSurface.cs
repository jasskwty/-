using System;
using UnityEngine;
using UnityEngine.EventSystems;

namespace CrimeEngine.UI
{
    /// <summary>The wall behind the cards: dragging it moves the view, the wheel brings it closer.</summary>
    public sealed class BoardSurface : MonoBehaviour, IDragHandler, IScrollHandler, IPointerClickHandler
    {
        private const float Closest = 1.25f;
        private const float Farthest = 0.28f;
        private const float StepPerNotch = 1.12f;

        private RectTransform _content;
        private Vector2 _limit;

        public event Action Clicked;

        /// <param name="content">Everything that hangs on the wall.</param>
        /// <param name="limit">Half the size of the wall in board units.</param>
        public void Setup(RectTransform content, Vector2 limit)
        {
            _content = content;
            _limit = limit;
        }

        /// <summary>Shows a part of the wall, as close as it fits.</summary>
        public void Frame(Rect part)
        {
            Vector2 view = ((RectTransform)transform).rect.size;
            float scale = Mathf.Clamp(Mathf.Min(view.x / part.width, view.y / part.height), Farthest, Closest);
            _content.localScale = new Vector3(scale, scale, 1f);
            Move(-part.center * scale);
        }

        public void OnDrag(PointerEventData eventData)
        {
            var area = (RectTransform)transform;
            RectTransformUtility.ScreenPointToLocalPointInRectangle(area, eventData.position, eventData.pressEventCamera, out Vector2 now);
            RectTransformUtility.ScreenPointToLocalPointInRectangle(area, eventData.position - eventData.delta, eventData.pressEventCamera, out Vector2 before);
            Move(_content.anchoredPosition + now - before);
        }

        public void OnScroll(PointerEventData eventData)
        {
            // The point under the pointer stays where it is.
            RectTransformUtility.ScreenPointToLocalPointInRectangle((RectTransform)transform, eventData.position, eventData.pressEventCamera, out Vector2 hand);
            float old = _content.localScale.x;
            float scale = Mathf.Clamp(old * Mathf.Pow(StepPerNotch, Mathf.Clamp(eventData.scrollDelta.y, -3f, 3f)), Farthest, Closest);
            _content.localScale = new Vector3(scale, scale, 1f);
            Move(hand - (hand - _content.anchoredPosition) * (scale / old));
        }

        public void OnPointerClick(PointerEventData eventData)
        {
            if (!eventData.dragging)
            {
                Clicked?.Invoke();
            }
        }

        private void Move(Vector2 position)
        {
            Vector2 limit = _limit * _content.localScale.x;
            _content.anchoredPosition = new Vector2(Mathf.Clamp(position.x, -limit.x, limit.x), Mathf.Clamp(position.y, -limit.y, limit.y));
        }
    }
}
