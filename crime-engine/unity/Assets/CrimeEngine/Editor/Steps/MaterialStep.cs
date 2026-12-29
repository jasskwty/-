using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using CrimeEngine.Gameplay;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering.HighDefinition;

namespace CrimeEngine.Editor
{
    /// <summary>
    /// Makes an HDRP material from every line of the shared table. It follows the rules by which Blender dresses the same
    /// surface, so the previews and the game look alike.
    /// </summary>
    internal static class MaterialStep
    {
        /// <summary>The second layer of a wet pane. It only bends the light of what lies behind.</summary>
        public const string RainBend = "RainGlassBend";
        private const string Rain = "RainGlass";

        private const float AlphaBlend = 0f;
        private const float AdditiveBlend = 1f;
        private const float RefractPlane = 1f;
        private const float RefractThin = 3f;
        private const float MirrorNormals = 1f;
        private const float KeepNormals = 2f;

        /// <summary>Metres of glass that light passes in a bottle and in a paperweight.</summary>
        private const float ThinGlass = 0.005f;
        private const float SolidGlass = 0.03f;

        /// <summary>Pixels by which the steepest side of a raindrop shifts the picture behind it.</summary>
        private const float RainBendPixels = 34f;

        /// <summary>Colour in which dried traces answer ultraviolet light.</summary>
        private static readonly Color TraceGlow = new Color(0.5f, 0.93f, 1f);

        /// <summary>Liquids stand inside glass, so they have to be drawn before it.</summary>
        private static readonly HashSet<string> Liquids = new HashSet<string> { "Water", "Tea" };

        /// <summary>Centimetres between the lowest and the highest point of a height map, as the texture scripts measured them.</summary>
        private static readonly Dictionary<string, float> ReliefDepths = new Dictionary<string, float>
        {
            { "ConcreteWall", 0.978f }, { "Brick", 0.938f }, { "BlockPainted", 0.328f }, { "TileWhite", 0.176f }
        };

        public static void Run(BuildLog log, Action<float> progress)
        {
            var table = DescriptionReader.Read<MaterialTable>(BuildPaths.MaterialTable);
            BuildPaths.EnsureFolder(BuildPaths.Materials);
            for (int i = 0; i < table.Materials.Length; i++)
            {
                MaterialEntry entry = table.Materials[i];
                progress(i / (float)table.Materials.Length);
                log.Try("Material " + entry.Name, () => Create(entry));
            }

            log.Try("Material " + RainBend, () => CreateRainBend(table.Materials.First(entry => entry.Name == Rain)));
            AssetDatabase.SaveAssets();
        }

        private static void Create(MaterialEntry entry)
        {
            Material material = Prepare(entry.Name, "HDRP/Lit");
            var maps = new Maps(entry);
            bool isClear = entry.Kind == MaterialKind.Glass || entry.Kind == MaterialKind.Fade;

            SetBase(material, entry, maps);
            SetGloss(material, entry, maps);
            SetDetail(material, entry);
            SetGlow(material, entry, maps);
            if (isClear)
            {
                SetClear(material, entry);
            }
            else
            {
                SetOpaque(material, entry);
            }

            HDMaterial.ValidateMaterial(material);
            if (Liquids.Contains(entry.Name))
            {
                HDMaterial.SetRenderingPass(material, HDMaterial.RenderingPass.BeforeRefraction);
            }

            EditorUtility.SetDirty(material);
        }

        /// <summary>A material with the default values of its shader. An existing file keeps its identity.</summary>
        private static Material Prepare(string name, string shaderName)
        {
            Shader shader = Shader.Find(shaderName);
            if (shader == null)
            {
                throw new FileNotFoundException("The shader " + shaderName + " is missing. Is the HDRP package installed?");
            }

            var fresh = new Material(shader);
            Material material = BuildPaths.LoadOrCreate(BuildPaths.Material(name), () => new Material(shader));
            material.shader = shader;
            material.CopyPropertiesFromMaterial(fresh);
            UnityEngine.Object.DestroyImmediate(fresh);
            material.enableInstancing = true;
            return material;
        }

        private static void SetBase(Material material, MaterialEntry entry, Maps maps)
        {
            float tiling = entry.Surface != null ? 1f / entry.Tile : 1f;
            material.SetTexture("_BaseColorMap", maps.Base);
            material.SetTextureScale("_BaseColorMap", new Vector2(tiling, tiling));
            material.SetColor("_BaseColor", entry.Tint);
            if (maps.Normal != null)
            {
                material.SetTexture("_NormalMap", maps.Normal);
                material.SetFloat("_NormalScale", entry.Normal);
            }

            if (entry.Double)
            {
                // Strands of hair have normals that point away from the head on both sides.
                material.SetFloat("_DoubleSidedEnable", 1f);
                material.SetFloat("_DoubleSidedNormalMode", IsHair(entry) ? KeepNormals : MirrorNormals);
                material.doubleSidedGI = true;
            }
        }

        private static void SetGloss(Material material, MaterialEntry entry, Maps maps)
        {
            material.SetFloat("_Metallic", entry.Metal ?? 0f);
            material.SetFloat("_Smoothness", entry.Smooth.y);
            if (maps.Mask == null)
            {
                return;
            }

            material.SetTexture("_MaskMap", maps.Mask);
            material.SetFloat("_SmoothnessRemapMin", entry.Smooth.x);
            material.SetFloat("_SmoothnessRemapMax", entry.Smooth.y);
            if (entry.Metal.HasValue)
            {
                material.SetFloat("_MetallicRemapMin", entry.Metal.Value);
                material.SetFloat("_MetallicRemapMax", entry.Metal.Value);
            }
        }

        private static void SetDetail(Material material, MaterialEntry entry)
        {
            if (entry.Detail == null)
            {
                return;
            }

            material.SetTexture("_DetailMap", Maps.Find(BuildPaths.Textures + "/People/" + entry.Detail + "_Detail", true));
            material.SetTextureScale("_DetailMap", new Vector2(entry.Repeat, entry.Repeat));
            material.SetFloat("_DetailAlbedoScale", 0.9f);
            material.SetFloat("_DetailNormalScale", 0.9f);
            material.SetFloat("_DetailSmoothnessScale", 0.6f);
        }

        private static void SetGlow(Material material, MaterialEntry entry, Maps maps)
        {
            if (entry.Glow <= 0f)
            {
                return;
            }

            // A screen glows with its own picture, a lamp with one colour.
            Texture2D picture = maps.Glow != null ? maps.Glow : entry.Picture != null && !entry.GlowColor.HasValue ? maps.Base : null;
            if (picture != null)
            {
                material.SetTexture("_EmissiveColorMap", picture);
            }

            HDMaterial.SetUseEmissiveIntensity(material, true);
            HDMaterial.SetEmissiveIntensity(material, entry.Glow, EmissiveIntensityUnit.Nits);
            HDMaterial.SetEmissiveColor(material, picture != null ? Color.white : entry.GlowColor ?? entry.Tint);
        }

        private static void SetOpaque(Material material, MaterialEntry entry)
        {
            // Fine bumps on shiny metal would sparkle in motion.
            material.SetFloat("_EnableGeometricSpecularAA", 1f);
            if (entry.Kind == MaterialKind.Cutout)
            {
                material.SetFloat("_AlphaCutoffEnable", 1f);
                material.SetFloat("_AlphaCutoff", AssetRules.CutoutThreshold);
            }

            if (IsHair(entry))
            {
                // The highlight of hair lies across the strands.
                material.SetMaterialType(MaterialId.LitAniso);
                material.SetFloat("_Anisotropy", 0.5f);
            }

            if (entry.Subsurface != Subsurface.None)
            {
                material.SetMaterialType(MaterialId.LitSSS);
                material.SetFloat("_TransmissionEnable", 0f);
                material.SetFloat("_SubsurfaceMask", 1f);
                HDMaterial.SetDiffusionProfile(material, BuildPaths.Load<DiffusionProfileSettings>(PipelineStep.ProfilePath(entry.Subsurface)));
            }

            material.SetFloat("_CoatMask", entry.Coat);
            if (entry.Relief)
            {
                SetRelief(material, entry);
            }
        }

        private static void SetRelief(Material material, MaterialEntry entry)
        {
            if (!ReliefDepths.TryGetValue(entry.Surface, out float depth))
            {
                throw new InvalidDataException("Nobody wrote down how deep the relief of " + entry.Surface + " is.");
            }

            material.SetTexture("_HeightMap", Maps.Find(entry.Stem + "_Height", true));
            material.SetFloat("_DisplacementMode", 2f);
            material.SetFloat("_HeightMapParametrization", 1f);
            material.SetFloat("_HeightPoMAmplitude", depth);

            // Texture coordinates are metres.
            material.SetFloat("_PPDPrimitiveLength", 1f);
            material.SetFloat("_PPDPrimitiveWidth", 1f);
        }

        private static void SetClear(Material material, MaterialEntry entry)
        {
            material.SetFloat("_SurfaceType", 1f);
            material.SetFloat("_TransparentSortPriority", entry.Order);
            material.SetFloat("_BlendMode", AlphaBlend);
            material.SetFloat("_ReceivesSSRTransparent", entry.Kind == MaterialKind.Glass && entry.Alpha > 0f ? 1f : 0f);

            // HDRP lets see-through surfaces cast the shadow of a solid one. This threshold keeps them out of every shadow.
            material.SetFloat("_AlphaCutoffEnable", 1f);
            material.SetFloat("_AlphaCutoff", 0f);
            material.SetFloat("_UseShadowThreshold", 1f);
            material.SetFloat("_AlphaCutoffShadow", 1f);

            if (entry.Reactive)
            {
                SetReactive(material);
            }
            else if (entry.Kind == MaterialKind.Fade)
            {
                // On a plain sheet reflections stay strong. Around a print there must not be any.
                SetPane(material, entry.Tint, entry.Alpha, entry.Surface != null);
            }
            else if (entry.Name == Rain)
            {
                // A wet pane reflects like the glass below it, but with the slopes of the drops.
                SetPane(material, entry.Tint, 0.08f, true);
            }
            else if (Liquids.Contains(entry.Name) || entry.Thin && entry.Alpha < 0.1f)
            {
                SetPane(material, entry.Tint, entry.Alpha, true);
            }
            else
            {
                SetRefraction(material, entry);
            }
        }

        private static void SetPane(Material material, Color tint, float alpha, bool keepsReflections)
        {
            tint.a = alpha;
            material.SetColor("_BaseColor", tint);
            material.SetFloat("_EnableBlendModePreserveSpecularLighting", keepsReflections ? 1f : 0f);
        }

        /// <summary>Coloured and solid glass shows the picture behind it through its own colour.</summary>
        private static void SetRefraction(Material material, MaterialEntry entry)
        {
            SetPane(material, entry.Tint, 0.04f, true);
            float thickness = entry.Thin ? ThinGlass : SolidGlass;
            material.SetFloat("_RefractionModel", entry.Thin ? RefractThin : RefractPlane);
            material.SetFloat("_Ior", 1.45f);
            material.SetFloat("_Thickness", thickness);
            material.SetFloat("_ATDistance", thickness);
            material.SetColor("_TransmittanceColor", Color.Lerp(Color.white, entry.Tint, Mathf.Min(1f, entry.Alpha * 1.4f)));
        }

        /// <summary>
        /// Traces that only ultraviolet light shows. Their light is added to the picture, and nothing but the lamp of the
        /// detective gives them any: no sky, no reflections, no fog.
        /// </summary>
        private static void SetReactive(Material material)
        {
            Color glow = TraceGlow;
            glow.a = 1f;
            material.SetColor("_BaseColor", glow);
            material.SetFloat("_BlendMode", AdditiveBlend);
            material.SetFloat("_EnableBlendModePreserveSpecularLighting", 0f);
            material.SetFloat("_EnableFogOnTransparent", 0f);
            material.SetFloat("_ReceivesSSRTransparent", 0f);

            // The occlusion channel of a mask is the only way to keep light from the surroundings away.
            material.SetTexture("_MaskMap", Maps.Find(BuildPaths.Textures + "/Surfaces/Smooth_Mask", true));
            material.SetFloat("_AORemapMin", 0f);
            material.SetFloat("_AORemapMax", 0f);
            material.SetFloat("_SmoothnessRemapMin", 0f);
            material.SetFloat("_SmoothnessRemapMax", 0f);
        }

        private static void CreateRainBend(MaterialEntry rain)
        {
            Material material = Prepare(RainBend, "HDRP/Unlit");
            material.SetFloat("_SurfaceType", 1f);
            material.SetFloat("_DistortionEnable", 1f);
            material.SetFloat("_DistortionOnly", 1f);
            material.SetFloat("_DistortionDepthTest", 1f);
            material.SetTexture("_DistortionVectorMap", Maps.Find(rain.Stem + "_Normal", true));
            material.SetFloat("_DistortionVectorScale", 2f);
            material.SetFloat("_DistortionVectorBias", -1f);
            material.SetFloat("_DistortionScale", RainBendPixels);
            material.SetFloat("_DistortionBlurScale", 0f);
            material.SetFloat("_DistortionBlurRemapMax", 0f);
            HDMaterial.ValidateMaterial(material);
            EditorUtility.SetDirty(material);
        }

        private static bool IsHair(MaterialEntry entry)
        {
            return entry.Name.StartsWith("Hair", StringComparison.Ordinal) || entry.Name.StartsWith("Lash", StringComparison.Ordinal);
        }

        /// <summary>Whether everything on a renderer lets light through, so that it needs no shadow at all.</summary>
        public static bool IsClear(Renderer renderer)
        {
            return renderer.sharedMaterials.All(material => material != null && material.GetFloat("_SurfaceType") > 0.5f);
        }

        /// <summary>Whether a renderer shows only traces that answer ultraviolet light.</summary>
        public static bool IsReactive(Renderer renderer, MaterialTable table)
        {
            return renderer.sharedMaterials.All(material => table.Materials.Any(entry => entry.Reactive && entry.Name == material.name));
        }

        /// <summary>The pictures that belong to one material.</summary>
        private readonly struct Maps
        {
            public readonly Texture2D Base;
            public readonly Texture2D Normal;
            public readonly Texture2D Mask;
            public readonly Texture2D Glow;

            public Maps(MaterialEntry entry)
            {
                Base = Find(entry.Stem + "_Base", true);
                Normal = Find(entry.Stem + "_Normal", false);
                Mask = Find(entry.Stem + "_Mask", false);
                Glow = Find(entry.Stem + "_Glow", false);
            }

            public static Texture2D Find(string stem, bool isRequired)
            {
                var texture = AssetDatabase.LoadAssetAtPath<Texture2D>(stem + ".png");
                if (texture == null)
                {
                    texture = AssetDatabase.LoadAssetAtPath<Texture2D>(stem + ".jpg");
                }

                return texture != null || !isRequired ? texture : throw new FileNotFoundException("The picture " + stem + " is missing.");
            }
        }
    }
}
