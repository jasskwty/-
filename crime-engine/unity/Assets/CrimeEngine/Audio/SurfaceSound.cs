using UnityEngine;

namespace CrimeEngine.Audio
{
    /// <summary>Tells what a floor sounds like. Without it a floor sounds like tile.</summary>
    public sealed class SurfaceSound : MonoBehaviour
    {
        [SerializeField] private SoundId footstep = SoundId.FootstepTile;

        public SoundId Footstep
        {
            get => footstep;
            set => footstep = value;
        }

        /// <summary>The sound of the floor below a foot.</summary>
        public static SoundId Below(Vector3 foot, LayerMask ground)
        {
            bool isHit = Physics.Raycast(foot + Vector3.up * 0.4f, Vector3.down, out RaycastHit hit, 1.2f, ground, QueryTriggerInteraction.Ignore);
            SurfaceSound surface = isHit ? hit.collider.GetComponentInParent<SurfaceSound>() : null;
            return surface != null ? surface.footstep : SoundId.FootstepTile;
        }
    }
}
