using UnityEngine;

namespace CrimeEngine.Rendering
{
    /// <summary>
    /// A light that belongs to a lamp and does what the lamp does: it flickers and goes out with it. The long tube beside
    /// the beam of a neon lamp is one. The soft light that floor and walls throw back is another, for quality levels that
    /// do not compute it from what is really in the room.
    /// </summary>
    [RequireComponent(typeof(Light))]
    public sealed class CompanionLight : MonoBehaviour
    {
        [SerializeField, Tooltip("The lamp this light belongs to.")] private Light source;

        private Light _light;
        private float _brightness;
        private float _sourceBrightness;

        /// <summary>Off for reflected light that the graphics card computes or that has been baked.</summary>
        public bool IsNeeded { get; set; } = true;

        private void Awake()
        {
            _light = GetComponent<Light>();
            _brightness = _light.intensity;
            _sourceBrightness = source.intensity;
        }

        private void LateUpdate()
        {
            _light.enabled = IsNeeded && source.isActiveAndEnabled;
            if (_light.enabled && _sourceBrightness > 0f)
            {
                _light.intensity = _brightness * source.intensity / _sourceBrightness;
            }
        }
    }
}
