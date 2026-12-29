using UnityEngine;

namespace CrimeEngine.Rendering
{
    /// <summary>A lamp that is not quite right: an old neon tube or a loose bulb.</summary>
    [RequireComponent(typeof(Light))]
    public sealed class FlickeringLight : MonoBehaviour
    {
        private static readonly int EmissiveColor = Shader.PropertyToID("_EmissiveColor");

        [SerializeField, Tooltip("The glowing part of the lamp.")] private Renderer tube;
        [SerializeField, Tooltip("Average seconds between two episodes.")] private float calmSeconds = 9f;
        [SerializeField, Range(0f, 1f), Tooltip("How far the light drops during an episode.")] private float depth = 0.75f;

        private Light _light;
        private Material _glow;
        private Color _glowColor;
        private float _brightness;
        private float _nextEpisode;
        private float _episodeEnd;

        /// <summary>0 to 1. The hum of the tube follows it.</summary>
        public float Level { get; private set; } = 1f;

        /// <summary>More tension in the room makes the episodes come sooner.</summary>
        public float Unrest { get; set; }

        private void Awake()
        {
            _light = GetComponent<Light>();
            _brightness = _light.intensity;
            if (tube != null)
            {
                _glow = tube.material;
                _glowColor = _glow.GetColor(EmissiveColor);
            }

            Schedule();
        }

        private void OnDestroy()
        {
            Destroy(_glow);
        }

        private void Update()
        {
            float now = Time.time;
            if (now >= _nextEpisode)
            {
                _episodeEnd = now + Random.Range(0.15f, 0.9f);
                Schedule();
            }

            float target = 1f;
            if (now < _episodeEnd)
            {
                target = Mathf.PerlinNoise(now * 23f, 3.1f) > 0.5f ? 1f : 1f - depth;
            }

            // Mains hum: a tube is never perfectly steady.
            float hum = 1f - 0.015f * Mathf.PerlinNoise(now * 60f, 8.7f);
            Level = Mathf.MoveTowards(Level, target, Time.deltaTime * 22f);
            _light.intensity = _brightness * Level * hum;
            if (_glow != null)
            {
                _glow.SetColor(EmissiveColor, _glowColor * Level);
            }
        }

        private void Schedule()
        {
            _nextEpisode = Time.time + calmSeconds * Random.Range(0.4f, 1.6f) / (1f + 2f * Unrest);
        }
    }
}
