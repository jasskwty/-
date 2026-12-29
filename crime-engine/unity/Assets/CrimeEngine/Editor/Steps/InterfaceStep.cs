using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.UI;
using TMPro;
using UnityEditor;
using UnityEngine;
using UnityEngine.TextCore.LowLevel;

namespace CrimeEngine.Editor
{
    /// <summary>Makes the fonts of the interface and lists its pictures.</summary>
    internal static class InterfaceStep
    {
        public const string Assets = BuildPaths.Libraries + "/InterfaceAssets.asset";

        /// <summary>All letters of a font in all their forms fit on one sheet of this size, so a page of text is drawn at once.</summary>
        private const int SheetSize = 2048;
        private const int LetterSize = 72;
        private const int LetterSpacing = 7;

        public static void Run(BuildLog log)
        {
            if (TMP_Settings.instance == null)
            {
                throw new InvalidOperationException("The essential resources of TextMesh Pro are missing. Import them with Window > TextMeshPro > Import TMP Essential Resources.");
            }

            var assets = BuildPaths.LoadOrCreate<InterfaceAssets>(Assets);
            log.Try("Font for text", () => assets.textFont = CreateFont("IBMPlexSansArabic-Regular"));
            log.Try("Font for headings", () => assets.boldFont = CreateFont("IBMPlexSansArabic-SemiBold"));
            log.Try("Font for documents", () => assets.documentFont = CreateFont("NotoNaskhArabic-Regular"));
            assets.sprites = LoadSprites(log).ToArray();
            EditorUtility.SetDirty(assets);
            AssetDatabase.SaveAssets();
        }

        private static IEnumerable<Sprite> LoadSprites(BuildLog log)
        {
            var sprites = new List<Sprite>();
            foreach (string file in BuildPaths.Files(BuildPaths.Sprites, ".png", ".jpg"))
            {
                log.Try("Picture " + file, () => sprites.Add(BuildPaths.Load<Sprite>(file)));
            }

            return sprites;
        }

        /// <summary>
        /// Letters are drawn onto the sheet of a font when a text needs them for the first time. An existing font asset stays
        /// as it is, because it can hold letters already.
        /// </summary>
        private static TMP_FontAsset CreateFont(string file)
        {
            string path = BuildPaths.GeneratedFonts + "/" + file + ".asset";
            var existing = AssetDatabase.LoadAssetAtPath<TMP_FontAsset>(path);
            if (existing != null)
            {
                return existing;
            }

            var source = BuildPaths.Load<Font>(BuildPaths.Fonts + "/" + file + ".ttf");
            TMP_FontAsset font = TMP_FontAsset.CreateFontAsset(source, LetterSize, LetterSpacing, GlyphRenderMode.SDFAA, SheetSize, SheetSize);
            if (font == null)
            {
                throw new InvalidOperationException("Unity cannot read " + file + ".");
            }

            BuildPaths.EnsureFolder(BuildPaths.GeneratedFonts);
            AssetDatabase.CreateAsset(font, path);
            AssetDatabase.AddObjectToAsset(font.atlasTexture, font);
            AssetDatabase.AddObjectToAsset(font.material, font);
            return font;
        }
    }
}
