using System;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

namespace CrimeEngine.Rendering
{
    /// <summary>
    /// What the windows let in: the sky, the sun or the moon, the haze of the room and the exposure of the camera.
    /// Every place owns one.
    /// </summary>
    public sealed class DayCycle : MonoBehaviour
    {
        /// <summary>The sky at one hour. Brightness is in stops, light in lux.</summary>
        [Serializable]
        public struct SkyKey
        {
            public float Hour;
            public Color Top;
            public Color Horizon;
            public Color Ground;
            public float SkyStops;
            public Color LightColor;
            public float LightLux;
        }

        private static readonly SkyKey[] Keys =
        {
            Key(0f, 0x0B1220, 0x1B2233, 0x05070B, 0.5f, 0x9DB4D8, 0.35f),
            Key(4.8f, 0x101A2E, 0x2A2F44, 0x07090E, 1.2f, 0x9DB4D8, 0.3f),
            Key(6.2f, 0x33507D, 0xD98F5E, 0x3A332E, 7f, 0xFFB27A, 900f),
            Key(8.5f, 0x4F7FB8, 0xC4D3DF, 0x6E675C, 10.4f, 0xFFE3BF, 16000f),
            Key(12.5f, 0x4C80C2, 0xD3E0EA, 0x7B7265, 11.2f, 0xFFF4E2, 38000f),
            Key(16.5f, 0x4F7AB0, 0xD8C7AC, 0x756855, 10.6f, 0xFFDDB0, 18000f),
            Key(18.2f, 0x2F3F66, 0xE0784A, 0x33291F, 7f, 0xFF9A5C, 800f),
            Key(19.4f, 0x141D33, 0x3B3449, 0x0A0A0E, 2.4f, 0x9DB4D8, 0.6f),
            Key(24f, 0x0B1220, 0x1B2233, 0x05070B, 0.5f, 0x9DB4D8, 0.35f)
        };

        [SerializeField] private Light sun;
        [SerializeField, Range(0f, 1f), Tooltip("How visible the beams of light are.")] private float haze = 0.35f;
        [SerializeField, Tooltip("Stops added to the metered exposure.")] private float exposureCompensation = -0.5f;
        [SerializeField, Range(-100f, 100f), Tooltip("White balance for the lamps of this place.")] private float lampBalance = -36f;
        [SerializeField, Range(0f, 1f), Tooltip("Share of the sky that reaches the inside of the room while nothing computes it.")] private float ambient = 0.3f;

        private HDAdditionalLightData _sunData;
        private GradientSky _sky;
        private Fog _fog;
        private WhiteBalance _balance;
        private IndirectLightingController _indirect;

        /// <summary>0 at noon, 1 in the middle of the night. Lamps and city lights use it.</summary>
        public float Darkness { get; private set; }

        private void Awake()
        {
            var profile = ScriptableObject.CreateInstance<VolumeProfile>();
            var volume = gameObject.AddComponent<Volume>();
            volume.isGlobal = true;
            volume.priority = 1f;
            volume.profile = profile;

            var environment = profile.Add<VisualEnvironment>();
            environment.skyType.Override((int)SkyType.Gradient);
            environment.skyAmbientMode.Override(SkyAmbientMode.Dynamic);
            _sky = profile.Add<GradientSky>();

            _fog = profile.Add<Fog>();
            _fog.enabled.Override(true);
            _fog.enableVolumetricFog.Override(true);
            _fog.meanFreePath.Override(Mathf.Lerp(220f, 28f, haze));
            _fog.baseHeight.Override(0f);
            _fog.maximumHeight.Override(12f);
            _fog.anisotropy.Override(0.45f);
            _fog.depthExtent.Override(28f);

            _balance = profile.Add<WhiteBalance>();
            _indirect = profile.Add<IndirectLightingController>();
            _indirect.indirectDiffuseLightingMultiplier.Override(ambient);

            var exposure = profile.Add<Exposure>();
            exposure.mode.Override(ExposureMode.AutomaticHistogram);
            exposure.meteringMode.Override(MeteringMode.CenterWeighted);
            exposure.limitMin.Override(1.5f);
            exposure.limitMax.Override(11f);
            exposure.compensation.Override(exposureCompensation);
            exposure.adaptationSpeedDarkToLight.Override(4f);
            exposure.adaptationSpeedLightToDark.Override(2f);
            if (sun != null)
            {
                _sunData = sun.GetComponent<HDAdditionalLightData>();
            }
        }

        /// <summary>
        /// The sky lights every corner alike, also those it cannot see. Unless rays or baked light probes find out what it
        /// really reaches, only a part of it is used.
        /// </summary>
        /// <param name="isComputed">Whether the shadows of the sky are known.</param>
        public void SetSkyOcclusion(bool isComputed)
        {
            _indirect.indirectDiffuseLightingMultiplier.Override(isComputed ? 1f : ambient);
        }

        /// <param name="hour">0 to 24.</param>
        /// <param name="isRaining">Clouds hide the sun and flatten the colours.</param>
        public void Apply(float hour, bool isRaining)
        {
            SkyKey key = Evaluate(hour);
            float cover = isRaining ? 0.8f : 0f;
            _sky.top.Override(Overcast(key.Top, cover));
            _sky.middle.Override(Overcast(key.Horizon, cover));
            _sky.bottom.Override(Overcast(key.Ground, cover));
            _sky.exposure.Override(key.SkyStops - cover * 1.2f);
            _fog.albedo.Override(Color.Lerp(Color.white, new Color(0.75f, 0.8f, 0.88f), cover));
            Darkness = Mathf.InverseLerp(9f, 1f, key.SkyStops);

            // Eyes get used to the light of lamps. A camera has to be told, or every evening would be orange.
            _balance.temperature.Override(Mathf.Lerp(-8f, lampBalance, Darkness));
            if (sun == null)
            {
                return;
            }

            // The sun crosses from east to west by day, the moon by night.
            bool isDay = hour > 5.5f && hour < 18.8f;
            float path = isDay ? Mathf.InverseLerp(5.5f, 18.8f, hour) : Mathf.Repeat(hour - 18.8f, 24f) / 10.7f;
            float height = Mathf.Sin(Mathf.Clamp01(path) * Mathf.PI) * (isDay ? 62f : 38f) + 6f;
            sun.transform.rotation = Quaternion.Euler(height, Mathf.Lerp(-80f, 80f, path), 0f);
            sun.color = key.LightColor;
            sun.intensity = key.LightLux * (1f - cover * 0.94f);
            if (_sunData != null)
            {
                _sunData.volumetricDimmer = Mathf.Lerp(0.6f, 1.6f, haze);
            }
        }

        private static SkyKey Evaluate(float hour)
        {
            hour = Mathf.Repeat(hour, 24f);
            int next = 1;
            while (Keys[next].Hour < hour)
            {
                next++;
            }

            SkyKey a = Keys[next - 1];
            SkyKey b = Keys[next];
            float t = Mathf.InverseLerp(a.Hour, b.Hour, hour);
            return new SkyKey
            {
                Hour = hour,
                Top = Color.Lerp(a.Top, b.Top, t),
                Horizon = Color.Lerp(a.Horizon, b.Horizon, t),
                Ground = Color.Lerp(a.Ground, b.Ground, t),
                SkyStops = Mathf.Lerp(a.SkyStops, b.SkyStops, t),
                LightColor = Color.Lerp(a.LightColor, b.LightColor, t),
                // Brightness is felt in ratios, so it is blended that way.
                LightLux = Mathf.Exp(Mathf.Lerp(Mathf.Log(a.LightLux), Mathf.Log(b.LightLux), t))
            };
        }

        private static Color Overcast(Color color, float cover)
        {
            float gray = color.grayscale;
            return Color.Lerp(color, new Color(gray * 0.94f, gray * 0.98f, gray * 1.06f), cover);
        }

        private static SkyKey Key(float hour, int top, int horizon, int ground, float stops, int light, float lux)
        {
            return new SkyKey
            {
                Hour = hour, Top = Hex(top), Horizon = Hex(horizon), Ground = Hex(ground), SkyStops = stops, LightColor = Hex(light), LightLux = lux
            };
        }

        private static Color Hex(int rgb)
        {
            return new Color(((rgb >> 16) & 255) / 255f, ((rgb >> 8) & 255) / 255f, (rgb & 255) / 255f).linear;
        }
    }
}
