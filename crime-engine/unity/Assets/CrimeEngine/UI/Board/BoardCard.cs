using System;
using UnityEngine;
using UnityEngine.EventSystems;

namespace CrimeEngine.UI
{
    /// <summary>A card on the wall. It can be moved, and chosen with a click.</summary>
    public sealed class BoardCard : MonoBehaviour, IPointerClickHandler, IBeginDragHandler, IDragHandler, IEndDragHandler
    {
        private RectTransform _rect;
        private Vector2 _grip;

        public event Action<BoardCard> Clicked;

        public event Action<BoardCard> Moved;

        public string NodeId { get; private set; }

        /// <summary>The pin that holds the card. Threads end here.</summary>
        public BoardPinHead Pin { get; private set; }

        public Vector2 Position
        {
            get => Pin.Rect.anchoredPosition;
            set
            {
                Pin.Rect.anchoredPosition = value;
                _rect.anchoredPosition = value;
            }
        }

        public void Setup(string nodeId, BoardPinHead pin)
        {
            NodeId = nodeId;
            Pin = pin;
            _rect = (RectTransform)transform;
        }

        public void OnPointerClick(PointerEventData eventData)
        {
            if (!eventData.dragging)
            {
                Clicked?.Invoke(this);
            }
        }

        public void OnBeginDrag(PointerEventData eventData)
        {
            transform.SetAsLastSibling();
            _grip = Position - PointerIn(_rect.parent, eventData);
        }

        public void OnDrag(PointerEventData eventData)
        {
            Position = PointerIn(_rect.parent, eventData) + _grip;
        }

        public void OnEndDrag(PointerEventData eventData)
        {
            Moved?.Invoke(this);
        }

        internal static Vector2 PointerIn(Transform area, PointerEventData eventData)
        {
            RectTransformUtility.ScreenPointToLocalPointInRectangle((RectTransform)area, eventData.position, eventData.pressEventCamera, out Vector2 point);
            return point;
        }
    }
}
