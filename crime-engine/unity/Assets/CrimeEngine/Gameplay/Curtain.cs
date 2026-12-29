using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>
    /// A curtain of simulated cloth. It hangs from its rail, stirs in the draught of the window and gives way to whoever
    /// brushes past it.
    /// </summary>
    [RequireComponent(typeof(Cloth))]
    public sealed class Curtain : MonoBehaviour
    {
        [SerializeField, Tooltip("How far the hem may swing, in metres.")] private float swing = 0.3f;
        [SerializeField, Tooltip("Strength of the draught, in metres per second squared.")] private float draught = 0.7f;

        private Cloth _cloth;

        /// <summary>Lets the curtain feel somebody.</summary>
        public void Feel(CapsuleCollider body)
        {
            _cloth.capsuleColliders = new[] { body };
        }

        private void Awake()
        {
            _cloth = GetComponent<Cloth>();
            Vector3[] points = _cloth.vertices;
            ClothSkinningCoefficient[] freedom = _cloth.coefficients;
            float top = float.NegativeInfinity;
            float hem = float.PositiveInfinity;
            foreach (Vector3 point in points)
            {
                top = Mathf.Max(top, point.y);
                hem = Mathf.Min(hem, point.y);
            }

            // The upper edge is sewn to the rings. Below it the cloth gets freer with every hand's breadth.
            for (int i = 0; i < freedom.Length; i++)
            {
                freedom[i].maxDistance = swing * Mathf.InverseLerp(top - 0.02f, hem, points[i].y);
            }

            _cloth.coefficients = freedom;
            _cloth.randomAcceleration = new Vector3(draught, 0f, draught);
        }
    }
}
