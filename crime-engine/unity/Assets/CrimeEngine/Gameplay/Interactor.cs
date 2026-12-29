using System;
using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>Finds what the detective is looking at and uses it.</summary>
    public sealed class Interactor : MonoBehaviour
    {
        private const float Reach = 2.3f;
        private const float AssistAngle = 6f;

        private readonly Collider[] _near = new Collider[32];
        private DetectiveController _detective;

        public event Action FocusChanged;

        /// <summary>The thing in front of the detective, or null.</summary>
        public Interactable Focus { get; private set; }

        public bool IsActive { get; set; }

        public void Initialize(DetectiveController detective)
        {
            _detective = detective;
        }

        private void Update()
        {
            if (_detective == null)
            {
                return;
            }

            Interactable found = IsActive ? Search() : null;
            // Compared by reference, because an item that was just put into a bag already counts as null.
            if (!ReferenceEquals(found, Focus))
            {
                Focus = found;
                FocusChanged?.Invoke();
            }
        }

        private Interactable Search()
        {
            Vector3 eye = _detective.EyePosition;
            Vector3 forward = _detective.LookRotation * Vector3.forward;
            if (Physics.Raycast(eye, forward, out RaycastHit hit, Reach, GameLayers.UsableMask, QueryTriggerInteraction.Collide))
            {
                Interactable direct = hit.collider.GetComponentInParent<Interactable>();
                if (direct != null && direct.IsAvailable)
                {
                    return direct;
                }
            }

            return Nearest(eye, forward);
        }

        /// <summary>A key on the floor is hard to hit exactly, so small items are found a little beside the centre too.</summary>
        private Interactable Nearest(Vector3 eye, Vector3 forward)
        {
            Interactable best = null;
            float bestAngle = AssistAngle;
            int count = Physics.OverlapSphereNonAlloc(eye + forward * (Reach * 0.5f), Reach * 0.6f, _near, 1 << GameLayers.Evidence, QueryTriggerInteraction.Collide);
            for (int i = 0; i < count; i++)
            {
                Vector3 center = _near[i].bounds.center;
                float angle = Vector3.Angle(forward, center - eye);
                if (angle >= bestAngle || Vector3.Distance(eye, center) > Reach)
                {
                    continue;
                }

                Interactable candidate = _near[i].GetComponentInParent<Interactable>();
                if (candidate != null && candidate.IsAvailable && !Physics.Linecast(eye, center, GameLayers.SolidMask, QueryTriggerInteraction.Ignore))
                {
                    best = candidate;
                    bestAngle = angle;
                }
            }

            return best;
        }
    }
}
