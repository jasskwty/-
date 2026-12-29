using System;
using UnityEngine;
using UnityEngine.EventSystems;

namespace CrimeEngine.UI
{
    /// <summary>The head of a pin. Pulling on it draws a new thread.</summary>
    public sealed class BoardPinHead : MonoBehaviour, IBeginDragHandler, IDragHandler, IEndDragHandler
    {
        /// <summary>A thread is being pulled. Carries the point of the hand in board units.</summary>
        public event Action<BoardPinHead, Vector2> Pulled;

        /// <summary>The hand let go over this object, which can be null.</summary>
        public event Action<BoardPinHead, GameObject> Dropped;

        public string NodeId { get; private set; }

        public RectTransform Rect { get; private set; }

        public void Setup(string nodeId)
        {
            NodeId = nodeId;
            Rect = (RectTransform)transform;
        }

        public void OnBeginDrag(PointerEventData eventData)
        {
            Pulled?.Invoke(this, BoardCard.PointerIn(Rect.parent, eventData));
        }

        public void OnDrag(PointerEventData eventData)
        {
            Pulled?.Invoke(this, BoardCard.PointerIn(Rect.parent, eventData));
        }

        public void OnEndDrag(PointerEventData eventData)
        {
            Dropped?.Invoke(this, eventData.pointerCurrentRaycast.gameObject);
        }
    }
}
