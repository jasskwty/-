using System;
using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>Finds what the detective is looking at and uses it.</summary>
    public sealed class Interactor : MonoBehaviour
    {
        private const float Reach = 2.3f;
        private const float AssistAngle = 6f;

        /// <summary>Beside a door or a drawer that is looked at, an item has to be closer to the centre of the view.</summary>
        private const float NarrowAssistAngle = 2f;

        /// <summary>Who stands close to a door has the eyes inside its trigger, so the search starts behind them.</summary>
        private const float StepBack = 0.3f;

        private readonly RaycastHit[] _hits = new RaycastHit[16];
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
            Interactable direct = Direct(eye, forward);
            if (direct is EvidenceObject)
            {
                return direct;
            }

            Interactable beside = Nearest(eye, forward, direct != null ? NarrowAssistAngle : AssistAngle);
            return beside != null ? beside : direct;
        }

        /// <summary>What the view meets first. An item of evidence comes before the door it sticks in.</summary>
        private Interactable Direct(Vector3 eye, Vector3 forward)
        {
            // The view ends at the first surface. Triggers in front of it have none of their own.
            bool isBlocked = Physics.Raycast(eye, forward, out RaycastHit surface, Reach, GameLayers.UsableMask, QueryTriggerInteraction.Ignore);
            float length = StepBack + (isBlocked ? surface.distance + 0.01f : Reach);
            int count = Physics.RaycastNonAlloc(eye - forward * StepBack, forward, _hits, length, GameLayers.UsableMask, QueryTriggerInteraction.Collide);
            Interactable best = null;
            float bestDistance = float.PositiveInfinity;
            for (int i = 0; i < count; i++)
            {
                Collider body = _hits[i].collider;
                bool isBehind = _hits[i].distance < StepBack && !body.bounds.Contains(eye);
                Interactable candidate = isBehind ? null : body.GetComponentInParent<Interactable>();
                if (candidate == null || !candidate.IsAvailable)
                {
                    continue;
                }

                float distance = candidate is EvidenceObject ? _hits[i].distance - length : _hits[i].distance;
                if (distance < bestDistance)
                {
                    best = candidate;
                    bestDistance = distance;
                }
            }

            return best;
        }

        /// <summary>A key on the floor is hard to hit exactly, so small items are found a little beside the centre too.</summary>
        private Interactable Nearest(Vector3 eye, Vector3 forward, float widestAngle)
        {
            Interactable best = null;
            float bestAngle = widestAngle;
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
