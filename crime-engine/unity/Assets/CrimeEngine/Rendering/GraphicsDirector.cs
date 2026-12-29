using System;
using CrimeEngine.Services;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

namespace CrimeEngine.Rendering
{
    /// <summary>
    /// Turns the chosen quality into HDRP settings. Ray traced reflections, ambient occlusion and global illumination are
    /// used where the card supports them; everywhere else the same effects run in screen space.
    /// </summary>
    public sealed class GraphicsDirector : MonoBehaviour
    {
        private static readonly FrameSettingsField[] AlwaysOn =
        {
            FrameSettingsField.LightLayers, FrameSettingsField.DecalLayers, FrameSettingsField.Decals,
            FrameSettingsField.SubsurfaceScattering, FrameSettingsField.Transmission, FrameSettingsField.AtmosphericScattering,
            FrameSettingsField.Volumetrics, FrameSettingsField.ReprojectionForVolumetrics, FrameSettingsField.MotionVectors,
            FrameSettingsField.ObjectMotionVectors, FrameSettingsField.SSAO, FrameSettingsField.CustomPass
        };

        [SerializeField] private Camera viewCamera;

        private GameSettings _settings;
        private HDAdditionalCameraData _cameraData;
        private ScreenSpaceReflection _reflections;
        private GlobalIllumination _globalIllumination;
        private ScreenSpaceAmbientOcclusion _occlusion;
        private ContactShadows _contactShadows;

        /// <summary>Raised after the quality has changed, so a place can adapt its lamps.</summary>
        public event Action Changed;

        public QualityTier ActiveTier { get; private set; }

        public bool IsRayTraced => ActiveTier == QualityTier.RayTraced;

        /// <summary>The card computes the light that surfaces throw at each other.</summary>
        public bool HasGlobalIllumination => ActiveTier == QualityTier.RayTraced || ActiveTier == QualityTier.Cinematic;

        /// <summary>The rate the display really allows, close to the one the player asked for.</summary>
        public double FrameRate { get; private set; } = 60;

        public static bool SupportsRayTracing => SystemInfo.supportsRayTracing;

        public void Initialize(GameSettings settings)
        {
            _settings = settings;
            _cameraData = viewCamera.GetComponent<HDAdditionalCameraData>();
            _cameraData.customRenderingSettings = true;
            _cameraData.allowDynamicResolution = true;
            _cameraData.antialiasing = HDAdditionalCameraData.AntialiasingMode.TemporalAntialiasing;

            var profile = ScriptableObject.CreateInstance<VolumeProfile>();
            var volume = gameObject.AddComponent<Volume>();
            volume.isGlobal = true;
            volume.priority = 10f;
            volume.profile = profile;
            _reflections = profile.Add<ScreenSpaceReflection>();
            _globalIllumination = profile.Add<GlobalIllumination>();
            _occlusion = profile.Add<ScreenSpaceAmbientOcclusion>();
            _contactShadows = profile.Add<ContactShadows>();

            _settings.Changed += Apply;
            Apply();
        }

        private void OnDestroy()
        {
            if (_settings != null)
            {
                _settings.Changed -= Apply;
            }
        }

        private static QualityTier Resolve(QualityTier requested)
        {
            if (requested == QualityTier.RayTraced && !SupportsRayTracing)
            {
                return QualityTier.Cinematic;
            }

            if (requested != QualityTier.Automatic)
            {
                return requested;
            }

            int memory = SystemInfo.graphicsMemorySize;
            if (SupportsRayTracing && memory >= 11000)
            {
                return QualityTier.RayTraced;
            }

            return memory >= 7500 ? QualityTier.Cinematic : memory >= 4500 ? QualityTier.Balanced : QualityTier.Performance;
        }

        private void Apply()
        {
            ActiveTier = Resolve(_settings.Quality);
            int level = Array.IndexOf(QualitySettings.names, ActiveTier.ToString());
            if (level >= 0 && level != QualitySettings.GetQualityLevel())
            {
                QualitySettings.SetQualityLevel(level, true);
            }

            ApplyFrameRate();
            bool rayTraced = IsRayTraced;
            bool high = HasGlobalIllumination;
            foreach (FrameSettingsField field in AlwaysOn)
            {
                Set(field, true);
            }

            Set(FrameSettingsField.RayTracing, rayTraced);
            Set(FrameSettingsField.SSR, ActiveTier != QualityTier.Performance);
            Set(FrameSettingsField.TransparentSSR, high);
            Set(FrameSettingsField.SSGI, high);
            Set(FrameSettingsField.ContactShadows, ActiveTier != QualityTier.Performance);
            Set(FrameSettingsField.ScreenSpaceShadows, rayTraced);
            _cameraData.TAAQuality = high ? HDAdditionalCameraData.TAAQualityLevel.High : HDAdditionalCameraData.TAAQualityLevel.Medium;

            int quality = high ? (int)ScalableSettingLevelParameter.Level.High : (int)ScalableSettingLevelParameter.Level.Medium;
            _reflections.enabled.Override(true);
            _reflections.tracing.Override(rayTraced ? RayCastingMode.RayTracing : RayCastingMode.RayMarching);
            _reflections.mode.Override(RayTracingMode.Performance);
            _reflections.usedAlgorithm.Override(high ? ScreenSpaceReflectionAlgorithm.PBRAccumulation : ScreenSpaceReflectionAlgorithm.Approximation);
            _reflections.quality.Override(quality);

            _globalIllumination.enable.Override(high);
            _globalIllumination.tracing.Override(rayTraced ? RayCastingMode.RayTracing : RayCastingMode.RayMarching);
            _globalIllumination.mode.Override(RayTracingMode.Performance);
            _globalIllumination.quality.Override(quality);

            _occlusion.rayTracing.Override(rayTraced);
            _occlusion.intensity.Override(rayTraced ? 1.1f : 1.6f);
            _occlusion.directLightingStrength.Override(0.15f);
            _occlusion.radius.Override(1.4f);
            _occlusion.quality.Override(quality);

            _contactShadows.enable.Override(ActiveTier != QualityTier.Performance);
            _contactShadows.length.Override(0.12f);
            Changed?.Invoke();
        }

        private void ApplyFrameRate()
        {
            double refresh = Screen.currentResolution.refreshRateRatio.value;
            if (refresh < 30)
            {
                refresh = 60;
            }

            int wanted = Mathf.Clamp(_settings.TargetFrameRate, 30, 240);
            QualitySettings.vSyncCount = Mathf.Clamp((int)Math.Round(refresh / wanted), 1, 4);
            FrameRate = refresh / QualitySettings.vSyncCount;
        }

        private void Set(FrameSettingsField field, bool enabled)
        {
            _cameraData.renderingPathCustomFrameSettingsOverrideMask.mask[(uint)field] = true;
            _cameraData.renderingPathCustomFrameSettings.SetEnabled(field, enabled);
        }
    }
}
