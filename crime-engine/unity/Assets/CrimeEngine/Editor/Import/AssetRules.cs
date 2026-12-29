using System;
using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEngine;

namespace CrimeEngine.Editor
{
    /// <summary>
    /// Import settings for everything that comes from Blender, decided from folders and file names. They apply on the very
    /// first import, so nobody has to click through three hundred files.
    /// </summary>
    internal sealed class AssetRules : AssetPostprocessor
    {
        private const string Desktop = "Standalone";

        /// <summary>Hair and leaves of paper keep their density in the distance when the mipmaps know this threshold.</summary>
        public const float CutoutThreshold = 0.35f;

        /// <summary>Pictures whose coordinates go beyond their edge on purpose.</summary>
        private static readonly HashSet<string> RepeatingPictures = new HashSet<string> { "Facade", "LockerNumbers", "CashSide", "HairStrands" };

        private static SpriteTable _sprites;

        public override uint GetVersion()
        {
            return 1;
        }

        private void OnPreprocessTexture()
        {
            var importer = (TextureImporter)assetImporter;
            if (assetPath.StartsWith(BuildPaths.Textures + "/", StringComparison.Ordinal))
            {
                PrepareSurface(importer);
            }
            else if (assetPath.StartsWith(BuildPaths.Sprites + "/", StringComparison.Ordinal))
            {
                PrepareSprite(importer);
            }
        }

        private void OnPreprocessModel()
        {
            if (assetPath.StartsWith(BuildPaths.Art + "/", StringComparison.Ordinal))
            {
                PrepareModel((ModelImporter)assetImporter);
            }
        }

        /// <summary>Blender names a movement after its armature too. The game wants the plain name, and all of them loop.</summary>
        private void OnPreprocessAnimation()
        {
            if (!assetPath.StartsWith(BuildPaths.Characters + "/", StringComparison.Ordinal))
            {
                return;
            }

            var importer = (ModelImporter)assetImporter;
            ModelImporterClipAnimation[] clips = importer.defaultClipAnimations;
            foreach (ModelImporterClipAnimation clip in clips)
            {
                clip.name = clip.takeName.Substring(clip.takeName.LastIndexOf('|') + 1);
                clip.loopTime = true;
            }

            importer.clipAnimations = clips;
        }

        private void OnPreprocessAudio()
        {
            if (assetPath.StartsWith(BuildPaths.Audio + "/", StringComparison.Ordinal))
            {
                PrepareAudio((AudioImporter)assetImporter);
            }
        }

        private void PrepareSurface(TextureImporter importer)
        {
            string file = Path.GetFileNameWithoutExtension(assetPath);
            int split = file.LastIndexOf('_');
            string name = file.Substring(0, split);
            string role = file.Substring(split + 1);
            bool isTiled = assetPath.Contains("/Surfaces/") || role == "Detail" || RepeatingPictures.Contains(name);
            importer.GetSourceTextureWidthAndHeight(out int width, out int height);
            bool isSheet = Mathf.Max(width, height) > 2048;

            importer.wrapMode = isTiled ? TextureWrapMode.Repeat : TextureWrapMode.Clamp;
            importer.anisoLevel = isTiled ? 8 : 4;
            importer.maxTextureSize = 4096;
            importer.mipmapEnabled = true;

            // Streaming needs sizes that are powers of two. A sheet of frames would lose the lines between its frames.
            importer.npotScale = isSheet ? TextureImporterNPOTScale.None : TextureImporterNPOTScale.ToLarger;
            importer.streamingMipmaps = !isSheet;
            importer.textureCompression = TextureImporterCompression.CompressedHQ;
            switch (role)
            {
                case "Base":
                case "Glow":
                    importer.sRGBTexture = true;
                    bool hasAlpha = importer.DoesSourceTextureHaveAlpha();
                    importer.alphaSource = hasAlpha ? TextureImporterAlphaSource.FromInput : TextureImporterAlphaSource.None;
                    importer.alphaIsTransparency = hasAlpha;
                    importer.mipMapsPreserveCoverage = hasAlpha && !isSheet;
                    importer.alphaTestReferenceValue = CutoutThreshold;
                    SetFormat(importer, TextureImporterFormat.BC7);
                    break;
                case "Normal":
                    importer.textureType = TextureImporterType.NormalMap;
                    SetFormat(importer, TextureImporterFormat.BC5);
                    break;
                case "Height":
                    var settings = new TextureImporterSettings();
                    importer.ReadTextureSettings(settings);
                    settings.textureType = TextureImporterType.SingleChannel;
                    settings.singleChannelComponent = TextureImporterSingleChannelComponent.Red;
                    settings.alphaSource = TextureImporterAlphaSource.None;
                    settings.sRGBTexture = false;
                    importer.SetTextureSettings(settings);
                    SetFormat(importer, TextureImporterFormat.BC4);
                    break;
                case "Mask":
                case "Detail":
                    importer.sRGBTexture = false;
                    importer.alphaSource = TextureImporterAlphaSource.FromInput;
                    SetFormat(importer, TextureImporterFormat.BC7);
                    break;
                default:
                    throw new InvalidDataException(assetPath + ": the ending _" + role + " is unknown.");
            }
        }

        private static void SetFormat(TextureImporter importer, TextureImporterFormat format)
        {
            TextureImporterPlatformSettings settings = importer.GetPlatformTextureSettings(Desktop);
            settings.overridden = true;
            settings.maxTextureSize = importer.maxTextureSize;
            settings.format = format;
            importer.SetPlatformTextureSettings(settings);
        }

        private void PrepareSprite(TextureImporter importer)
        {
            string file = Path.GetFileNameWithoutExtension(assetPath);
            _sprites ??= DescriptionReader.Read<SpriteTable>(BuildPaths.SpriteTable);
            _sprites.Borders.TryGetValue(file, out float border);

            // Pictures of finds and people are shown at many sizes. Everything else is drawn close to its own size.
            bool isPicture = file.StartsWith("ev_", StringComparison.Ordinal) || file.StartsWith("pp_", StringComparison.Ordinal);
            var settings = new TextureImporterSettings();
            importer.ReadTextureSettings(settings);
            settings.textureType = TextureImporterType.Sprite;
            settings.spriteMode = (int)SpriteImportMode.Single;
            settings.spriteMeshType = SpriteMeshType.FullRect;
            settings.spritePixelsPerUnit = 100f;
            settings.spriteBorder = Vector4.one * border;
            settings.sRGBTexture = true;
            settings.alphaIsTransparency = true;
            settings.mipmapEnabled = isPicture;
            settings.wrapMode = TextureWrapMode.Clamp;
            settings.filterMode = isPicture ? FilterMode.Trilinear : FilterMode.Bilinear;
            settings.npotScale = TextureImporterNPOTScale.None;
            importer.SetTextureSettings(settings);
            importer.maxTextureSize = 2048;
            importer.textureCompression = isPicture ? TextureImporterCompression.CompressedHQ : TextureImporterCompression.Uncompressed;
        }

        private void PrepareModel(ModelImporter importer)
        {
            bool isPlace = assetPath.StartsWith(BuildPaths.Environments + "/", StringComparison.Ordinal);
            bool isPerson = assetPath.StartsWith(BuildPaths.Characters + "/", StringComparison.Ordinal);
            bool isMovement = isPerson && Path.GetFileNameWithoutExtension(assetPath).EndsWith("_Clips", StringComparison.Ordinal);

            importer.globalScale = 1f;
            importer.useFileScale = true;
            importer.preserveHierarchy = true;
            importer.sortHierarchyByName = false;
            importer.importCameras = false;
            importer.importLights = false;
            importer.importVisibility = false;
            importer.importConstraints = false;
            importer.addCollider = false;
            importer.generateSecondaryUV = false;
            importer.weldVertices = true;
            importer.meshCompression = ModelImporterMeshCompression.Off;

            // Cloth and exact colliders are computed from the points of the mesh when a place opens.
            importer.isReadable = isPlace;

            importer.importNormals = ModelImporterNormals.Import;
            importer.importTangents = ModelImporterTangents.CalculateMikk;
            importer.importBlendShapes = !isMovement;
            importer.importBlendShapeNormals = ModelImporterNormals.Calculate;

            importer.materialImportMode = isMovement ? ModelImporterMaterialImportMode.None : ModelImporterMaterialImportMode.ImportStandard;
            importer.materialLocation = ModelImporterMaterialLocation.InPrefab;
            importer.materialName = ModelImporterMaterialName.BasedOnMaterialName;

            importer.animationType = isPerson ? ModelImporterAnimationType.Generic : ModelImporterAnimationType.None;
            importer.importAnimation = isMovement;
            if (isPerson)
            {
                importer.avatarSetup = ModelImporterAvatarSetup.NoAvatar;
                importer.optimizeGameObjects = false;
            }

            if (isMovement)
            {
                // Feet that stand still give away every simplification.
                importer.animationCompression = ModelImporterAnimationCompression.KeyframeReduction;
                importer.animationRotationError = 0.1f;
                importer.animationPositionError = 0.1f;
                importer.animationScaleError = 0.5f;
            }
        }

        private void PrepareAudio(AudioImporter importer)
        {
            bool isShort = assetPath.StartsWith(BuildPaths.Audio + "/Effects/", StringComparison.Ordinal);
            AudioImporterSampleSettings settings = importer.defaultSampleSettings;
            importer.forceToMono = isShort;
            importer.loadInBackground = !isShort;
            settings.preloadAudioData = true;
            settings.sampleRateSetting = AudioSampleRateSetting.PreserveSampleRate;
            settings.loadType = isShort ? AudioClipLoadType.DecompressOnLoad : AudioClipLoadType.CompressedInMemory;
            settings.compressionFormat = isShort ? AudioCompressionFormat.ADPCM : AudioCompressionFormat.Vorbis;
            settings.quality = 0.7f;
            importer.defaultSampleSettings = settings;
        }
    }
}
