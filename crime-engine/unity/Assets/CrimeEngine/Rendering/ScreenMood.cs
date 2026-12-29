using CrimeEngine.Services;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

namespace CrimeEngine.Rendering
{
    /// <summary>
    /// The look of the lens and the film: ACES tone mapping, grain, vignette, depth of field and motion blur. It becomes
    /// harsher as the tension rises.
    /// </summary>
    public sealed class ScreenMood : MonoBehaviour
    {
        private const float ResponseSpeed = 3f;
        private const float FocusSpeed = 9f;

        private GameSettings _settings;
        private Vignette _vignette;
        private FilmGrain _grain;
        private ChromaticAberration _aberration;
        private ColorAdjustments _color;
        private DepthOfField _depthOfField;
        private MotionBlur _motionBlur;
        private float _tension;
        private float _focus = 5f;
        private float _blur;
        private float _iris;

        /// <summary>0 is a quiet search, 1 is the moment before a confession.</summary>
        public float Tension { get; set; }

        /// <summary>Distance to what should be sharp, in metres.</summary>
        public float FocusDistance { get; set; } = 5f;

        /// <summary>0 to 1.</summary>
        public float Blur { get; set; }

        /// <summary>Closes the edges of the picture, for the magnifier and the camera viewfinder.</summary>
        public float Iris { get; set; }

        public void Initialize(GameSettings settings)
        {
            _settings = settings;
            var profile = ScriptableObject.CreateInstance<VolumeProfile>();
            var volume = gameObject.AddComponent<Volume>();
            volume.isGlobal = true;
            volume.priority = 20f;
            volume.profile = profile;

            var tonemapping = profile.Add<Tonemapping>();
            tonemapping.mode.Override(TonemappingMode.ACES);

            var bloom = profile.Add<Bloom>();
            bloom.intensity.Override(0.18f);
            bloom.scatter.Override(0.68f);

            // Cool shadows against warm lamps give the picture its night-time colour contrast.
            var toning = profile.Add<SplitToning>();
            toning.shadows.Override(new Color(0.36f, 0.45f, 0.55f));
            toning.highlights.Override(new Color(0.58f, 0.5f, 0.42f));
            toning.balance.Override(-12f);

            _vignette = profile.Add<Vignette>();
            _vignette.smoothness.Override(0.42f);
            _grain = profile.Add<FilmGrain>();
            _grain.type.Override(FilmGrainLookup.Medium3);
            _grain.response.Override(0.75f);
            _aberration = profile.Add<ChromaticAberration>();
            _color = profile.Add<ColorAdjustments>();
            _depthOfField = profile.Add<DepthOfField>();
            _motionBlur = profile.Add<MotionBlur>();
            _motionBlur.cameraMotionBlur.Override(true);
            _settings.Changed += ApplySettings;
            ApplySettings();
            Apply();
        }

        private void OnDestroy()
        {
            if (_settings != null)
            {
                _settings.Changed -= ApplySettings;
            }
        }

        private void ApplySettings()
        {
            _motionBlur.intensity.Override(_settings.MotionBlur ? 0.35f : 0f);
            _grain.active = _settings.FilmGrain;
        }

        private void Update()
        {
            float response = 1f - Mathf.Exp(-ResponseSpeed * Time.unscaledDeltaTime);
            float focus = 1f - Mathf.Exp(-FocusSpeed * Time.unscaledDeltaTime);
            _tension = Mathf.Lerp(_tension, Mathf.Clamp01(Tension), response);
            _iris = Mathf.Lerp(_iris, Mathf.Clamp01(Iris), focus);
            _focus = Mathf.Lerp(_focus, FocusDistance, focus);
            _blur = Mathf.Lerp(_blur, Mathf.Clamp01(Blur), focus);
            Apply();
        }

        private void Apply()
        {
            _vignette.intensity.Override(Mathf.Clamp01(0.24f + 0.14f * _tension + 0.35f * _iris));
            _grain.intensity.Override(0.18f + 0.16f * _tension);
            _aberration.intensity.Override(0.12f * _tension + 0.1f * _iris);
            _color.saturation.Override(-10f - 22f * _tension);
            _color.contrast.Override(8f + 12f * _tension);

            bool isBlurred = _blur > 0.02f;
            _depthOfField.focusMode.Override(isBlurred ? DepthOfFieldMode.Manual : DepthOfFieldMode.Off);
            if (isBlurred)
            {
                // The sharp zone narrows as the blur grows.
                float depth = Mathf.Lerp(0.9f, 0.12f, _blur);
                _depthOfField.nearFocusStart.Override(0f);
                _depthOfField.nearFocusEnd.Override(Mathf.Max(0.02f, _focus * (1f - depth)));
                _depthOfField.farFocusStart.Override(_focus * (1f + depth));
                _depthOfField.farFocusEnd.Override(_focus * (1f + depth) + Mathf.Lerp(14f, 1.2f, _blur));
            }
        }
    }
}
