using System;
using System.IO;
using UnityEditor;
using UnityEngine;
using Object = UnityEngine.Object;

namespace CrimeEngine.Editor
{
    /// <summary>Where everything lies that the project builder reads and writes.</summary>
    internal static class BuildPaths
    {
        public const string Root = "Assets/CrimeEngine";
        public const string Art = Root + "/Art";
        public const string Textures = Art + "/Textures";
        public const string Environments = Art + "/Environments";
        public const string Evidence = Art + "/Evidence";
        public const string Tools = Art + "/Tools";
        public const string Characters = Art + "/Characters";
        public const string Audio = Art + "/Audio";
        public const string Fonts = Root + "/UI/Fonts";
        public const string Sprites = Root + "/UI/Sprites";
        public const string MaterialTable = Art + "/materials.json";
        public const string SpriteTable = Sprites + "/sprites.json";
        public const string ToolTable = Tools + "/tools.json";

        /// <summary>Everything in here is made by the builder and can be made again.</summary>
        public const string Generated = Root + "/Generated";
        public const string Materials = Generated + "/Materials";
        public const string Pipeline = Generated + "/Pipeline";
        public const string Prefabs = Generated + "/Prefabs";
        public const string Libraries = Generated + "/Libraries";
        public const string GeneratedFonts = Generated + "/Fonts";

        public const string Scenes = Root + "/Scenes";
        public const string GameScene = Scenes + "/Game.unity";

        public static string Material(string name)
        {
            return Materials + "/" + name + ".mat";
        }

        public static string Scene(string place)
        {
            return Scenes + "/" + place + ".unity";
        }

        /// <summary>Creates a folder below Assets with all its parents.</summary>
        public static void EnsureFolder(string path)
        {
            if (AssetDatabase.IsValidFolder(path))
            {
                return;
            }

            string parent = Path.GetDirectoryName(path)?.Replace('\\', '/');
            EnsureFolder(parent);
            AssetDatabase.CreateFolder(parent, Path.GetFileName(path));
        }

        /// <summary>An asset that must be there.</summary>
        public static T Load<T>(string path) where T : Object
        {
            var asset = AssetDatabase.LoadAssetAtPath<T>(path);
            return asset != null ? asset : throw new FileNotFoundException("The project has no " + typeof(T).Name + " at " + path + ".");
        }

        /// <summary>
        /// Returns the generated asset at a path, or makes it. An existing one is filled in again and never replaced, so that
        /// everything that refers to it keeps working.
        /// </summary>
        public static T LoadOrCreate<T>(string path, Func<T> create) where T : Object
        {
            var asset = AssetDatabase.LoadAssetAtPath<T>(path);
            if (asset != null)
            {
                return asset;
            }

            EnsureFolder(Path.GetDirectoryName(path)?.Replace('\\', '/'));
            asset = create();
            AssetDatabase.CreateAsset(asset, path);
            return asset;
        }

        public static T LoadOrCreate<T>(string path) where T : ScriptableObject
        {
            return LoadOrCreate(path, ScriptableObject.CreateInstance<T>);
        }

        /// <summary>The files of a folder with one of the endings, as asset paths in a fixed order.</summary>
        public static string[] Files(string folder, params string[] endings)
        {
            if (!Directory.Exists(folder))
            {
                return Array.Empty<string>();
            }

            string[] files = Directory.GetFiles(folder, "*", SearchOption.AllDirectories);
            files = Array.FindAll(files, file => Array.Exists(endings, ending => file.EndsWith(ending, StringComparison.OrdinalIgnoreCase)));
            files = Array.ConvertAll(files, file => file.Replace('\\', '/'));
            Array.Sort(files, StringComparer.Ordinal);
            return files;
        }
    }
}
