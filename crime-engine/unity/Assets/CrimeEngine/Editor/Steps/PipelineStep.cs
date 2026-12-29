using System;
using System.Reflection;
using CrimeEngine.Services;
using UnityEditor;
using UnityEditor.Rendering;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.HighDefinition;

namespace CrimeEngine.Editor
{
    /// <summary>
    /// The HDRP asset of every quality level, the way light travels through skin and eyes, and the volume with everything
    /// that never changes while the game runs.
    /// </summary>
    internal static class PipelineStep
    {
        public const string LookProfile = BuildPaths.Pipeline + "/Look.asset";

        private static readonly QualityTier[] Tiers = { QualityTier.Performance, QualityTier.Balanced, QualityTier.Cinematic, QualityTier.RayTraced };

        /// <summary>Millimetres that red, green and blue light wander below the surface.</summary>
        private static readonly Color SkinDistance = new Color(1.8f, 0.76f, 0.47f);
        private static readonly Color EyeDistance = new Color(1.2f, 0.74f, 0.6f);

        public static void Run()
        {
            CreateQualityLevels();
            CreateLook(CreateProfile("Skin", SkinDistance), CreateProfile("Eye", EyeDistance));
            AssetDatabase.SaveAssets();
        }

        public static string ProfilePath(Subsurface kind)
        {
            return BuildPaths.Pipeline + "/" + kind + ".asset";
        }

        private static void CreateQualityLevels()
        {
            string[] levels = QualitySettings.names;
            foreach (QualityTier tier in Tiers)
            {
                int level = Array.IndexOf(levels, tier.ToString());
                if (level < 0)
                {
                    throw new InvalidOperationException("Project Settings > Quality has no level named " + tier + ".");
                }

                var asset = BuildPaths.LoadOrCreate<HDRenderPipelineAsset>(BuildPaths.Pipeline + "/HDRP_" + tier + ".asset");
                asset.currentPlatformRenderPipelineSettings = Describe(asset.currentPlatformRenderPipelineSettings, tier);
                EditorUtility.SetDirty(asset);
                QualitySettings.SetQualityLevel(level, false);
                QualitySettings.renderPipeline = asset;
                if (tier == QualityTier.Cinematic)
                {
                    GraphicsSettings.defaultRenderPipeline = asset;
                }
            }

            QualitySettings.SetQualityLevel(Array.IndexOf(levels, QualityTier.Cinematic.ToString()), false);
        }

        /// <summary>What the shaders and buffers of a level can do. Which effect is really used is decided while the game runs.</summary>
        private static RenderPipelineSettings Describe(RenderPipelineSettings settings, QualityTier tier)
        {
            bool isHigh = tier >= QualityTier.Cinematic;
            bool isRayTraced = tier == QualityTier.RayTraced;

            settings.supportLightLayers = true;
            settings.supportSSR = tier != QualityTier.Performance;
            settings.supportSSRTransparent = isHigh;
            settings.supportSSGI = isHigh;
            settings.supportRayTracing = isRayTraced;
            settings.supportDistortion = true;
            settings.colorBufferFormat = isHigh
                ? RenderPipelineSettings.ColorBufferFormat.R16G16B16A16
                : RenderPipelineSettings.ColorBufferFormat.R11G11B10;

            // Nothing in the game uses these, and every one of them doubles the number of shaders to compile.
            settings.supportDecals = false;
            settings.supportDecalLayers = false;
            settings.supportCustomPass = false;
            settings.supportWater = false;
            settings.supportScreenSpaceLensFlare = false;
            settings.supportDataDrivenLensFlare = false;
            settings.supportRuntimeAOVAPI = false;

            settings.hdShadowInitParams = DescribeShadows(settings.hdShadowInitParams, tier);
            settings.lightSettings.useContactShadow = new BoolScalableSetting(new[] { false, true, true }, ScalableSettingSchemaId.With3Levels);

            // Rooms are drawn from the graphics card's own list of objects, and it leaves out what stands behind walls.
            settings.gpuResidentDrawerSettings.mode = GPUResidentDrawerMode.InstancedDrawing;
            settings.gpuResidentDrawerSettings.enableOcclusionCullingInCameras = true;

            // The frame rate governor lowers the resolution when a frame takes too long and raises it again afterwards.
            settings.dynamicResolutionSettings.enabled = true;
            settings.dynamicResolutionSettings.useMipBias = true;
            settings.dynamicResolutionSettings.minPercentage = 50f;
            settings.dynamicResolutionSettings.maxPercentage = 100f;
            return settings;
        }

        private static HDShadowInitParameters DescribeShadows(HDShadowInitParameters shadows, QualityTier tier)
        {
            bool isFast = tier == QualityTier.Performance;
            bool isHigh = tier >= QualityTier.Cinematic;

            // Lamps use the first level for the six sides of a bulb and the second one for a cone.
            int[] punctual = isFast ? new[] { 256, 512, 1024, 2048 } : new[] { 512, 1024, 2048, 2048 };
            int[] area = isFast ? new[] { 256, 256, 512, 1024 } : new[] { 256, 512, 1024, 2048 };
            int[] sun = isFast ? new[] { 512, 1024, 1024, 2048 } : new[] { 1024, 2048, 2048, 4096 };
            shadows.shadowResolutionPunctual = new IntScalableSetting(punctual, ScalableSettingSchemaId.With4Levels);
            shadows.shadowResolutionArea = new IntScalableSetting(area, ScalableSettingSchemaId.With4Levels);
            shadows.shadowResolutionDirectional = new IntScalableSetting(sun, ScalableSettingSchemaId.With4Levels);

            // Maps of furniture are kept and copied below the moving people, so both atlases need the same space.
            int atlas = isFast ? 2048 : 4096;
            shadows.punctualLightShadowAtlas.shadowAtlasResolution = atlas;
            shadows.cachedPunctualLightShadowAtlas = atlas;
            shadows.areaLightShadowAtlas.shadowAtlasResolution = 2048;
            shadows.cachedAreaLightShadowAtlas = 2048;

            shadows.punctualShadowFilteringQuality = isFast ? HDShadowFilteringQuality.Low : isHigh ? HDShadowFilteringQuality.High : HDShadowFilteringQuality.Medium;
            shadows.directionalShadowFilteringQuality = isHigh ? HDShadowFilteringQuality.High : HDShadowFilteringQuality.Medium;
            shadows.areaShadowFilteringQuality = HDAreaShadowFilteringQuality.Medium;
            shadows.supportScreenSpaceShadows = tier == QualityTier.RayTraced;
            return shadows;
        }

        private static DiffusionProfileSettings CreateProfile(string name, Color distance)
        {
            var profile = BuildPaths.LoadOrCreate<DiffusionProfileSettings>(BuildPaths.Pipeline + "/" + name + ".asset");

            // HDRP makes the number that shaders know a profile by from its file, at the moment it wakes up. A new profile
            // has got its file only just now, so it is woken up a second time.
            MethodInfo wake = typeof(DiffusionProfileSettings).GetMethod("OnEnable", BindingFlags.Instance | BindingFlags.NonPublic);
            wake?.Invoke(profile, null);
            profile.scatteringDistance = distance;
            profile.indexOfRefraction = 1.4f;
            profile.worldScale = 1f;

            // Skin has a soft and an oily layer of reflections.
            profile.primarySmoothnessMultiplier = 1.25f;
            profile.secondarySmoothnessMultiplier = 0.8f;
            profile.lobeMix = 0.35f;
            EditorUtility.SetDirty(profile);

            using (var serialized = new SerializedObject(profile))
            {
                if (serialized.FindProperty("profile.hash").longValue == 0)
                {
                    throw new InvalidOperationException("The diffusion profile " + name + " has no number. Build the project once more.");
                }
            }

            return profile;
        }

        private static void CreateLook(params DiffusionProfileSettings[] profiles)
        {
            BuildPaths.EnsureFolder(BuildPaths.Pipeline);
            var look = AssetDatabase.LoadAssetAtPath<VolumeProfile>(LookProfile);
            if (look == null)
            {
                look = VolumeProfileFactory.CreateVolumeProfileAtPath(LookProfile);
            }

            Part<DiffusionProfileList>(look).diffusionProfiles.Override(profiles);

            // The longest view through a window ends at the houses across the street.
            var shadows = Part<HDShadowSettings>(look);
            shadows.maxShadowDistance.Override(45f);
            shadows.cascadeShadowSplitCount.Override(4);
            shadows.cascadeShadowSplit0.Override(0.09f);
            shadows.cascadeShadowSplit1.Override(0.2f);
            shadows.cascadeShadowSplit2.Override(0.45f);

            var rays = Part<RayTracingSettings>(look);
            rays.extendShadowCulling.Override(true);
            rays.extendCameraCulling.Override(true);
            Part<LightCluster>(look).cameraClusterRange.Override(20f);
            EditorUtility.SetDirty(look);
        }

        private static T Part<T>(VolumeProfile profile) where T : VolumeComponent
        {
            if (!profile.TryGet(out T part))
            {
                part = VolumeProfileFactory.CreateVolumeComponent<T>(profile);
            }

            EditorUtility.SetDirty(part);
            return part;
        }
    }
}
