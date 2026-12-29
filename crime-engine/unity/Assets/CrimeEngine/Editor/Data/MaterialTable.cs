using System;
using Newtonsoft.Json;
using UnityEngine;

namespace CrimeEngine.Editor
{
    /// <summary>The list of all materials. Blender uses the same one for its previews.</summary>
    internal sealed class MaterialTable
    {
        public MaterialEntry[] Materials = Array.Empty<MaterialEntry>();
    }

    internal enum MaterialKind
    {
        Lit,
        Glass,
        Cutout,
        Fade
    }

    internal enum Subsurface
    {
        None,
        Skin,
        Eye
    }

    /// <summary>One material. Values that are missing in the file have the defaults given here.</summary>
    internal sealed class MaterialEntry
    {
        public string Name;

        /// <summary>A repeating surface. Its texture coordinates are metres.</summary>
        public string Surface;

        /// <summary>A single picture. Its texture coordinates run from 0 to 1.</summary>
        public string Picture;
        public string Folder = "Pictures";
        public Color Tint = Color.white;
        public MaterialKind Kind = MaterialKind.Lit;

        /// <summary>Replaces the metal channel of the mask.</summary>
        public float? Metal;

        /// <summary>The smoothness channel is spread over this range.</summary>
        public Vector2 Smooth = new Vector2(0f, 1f);
        public float Normal = 1f;

        /// <summary>Width of the repeating picture in metres.</summary>
        public float Tile = 1f;
        public float Alpha = 1f;

        /// <summary>Brightness of the glow in nits.</summary>
        public float Glow;

        [JsonProperty("glow_color")] public Color? GlowColor;

        /// <summary>Both sides are visible.</summary>
        public bool Double;

        /// <summary>Clear lacquer on top, 0 to 1.</summary>
        public float Coat;

        /// <summary>A pane, not a solid body.</summary>
        public bool Thin = true;

        /// <summary>A repeating picture with light and normals for close views.</summary>
        public string Detail;

        /// <summary>How often the detail repeats over the picture.</summary>
        public float Repeat = 1f;
        public Subsurface Subsurface = Subsurface.None;

        /// <summary>Uses the height map.</summary>
        public bool Relief;

        /// <summary>Glows only under ultraviolet light.</summary>
        public bool Reactive;

        /// <summary>See-through surfaces with a higher number are drawn later.</summary>
        public int Order;

        /// <summary>The start of the file names of its pictures, with the folder.</summary>
        public string Stem => BuildPaths.Textures + "/" + (Surface != null ? "Surfaces/" + Surface : Folder + "/" + Picture);
    }
}
