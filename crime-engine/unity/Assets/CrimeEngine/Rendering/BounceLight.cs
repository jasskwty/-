using UnityEngine;

namespace CrimeEngine.Rendering
{
    /// <summary>
    /// The light that floor and walls throw back from a lamp. The higher quality levels compute it from what is really in
    /// the room. The others get this soft second lamp instead, which follows its source when that flickers or goes out.
    /// </summary>
    [RequireComponent(typeof(Light))]
    public sealed class BounceLight : MonoBehaviour
    {
        [SerializeField, Tooltip("The lamp this light comes from.")] private Light source;

        private Light _light;
        private float _brightness;
        private float _sourceBrightness;

        /// <summary>Off while the graphics card computes reflected light, or when it has been baked.</summary>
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
