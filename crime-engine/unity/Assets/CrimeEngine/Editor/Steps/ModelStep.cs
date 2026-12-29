using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;
using Object = UnityEngine.Object;

namespace CrimeEngine.Editor
{
    /// <summary>
    /// Connects the material names in the files from Blender with the materials of the project. Files that are connected
    /// already are not imported again.
    /// </summary>
    internal static class ModelStep
    {
        public static void Run(BuildLog log, Action<float> progress)
        {
            string[] models = BuildPaths.Files(BuildPaths.Art, ".fbx");
            if (models.Length == 0)
            {
                throw new FileNotFoundException("There are no models in " + BuildPaths.Art + ". Export them from Blender first.");
            }

            var changed = new List<string>();
            for (int i = 0; i < models.Length; i++)
            {
                string path = models[i];
                progress(0.5f * i / models.Length);
                log.Try("Model " + path, () =>
                {
                    if (Connect(path))
                    {
                        changed.Add(path);
                    }
                });
            }

            for (int i = 0; i < changed.Count; i++)
            {
                progress(0.5f + 0.5f * i / changed.Count);
                AssetDatabase.WriteImportSettingsIfDirty(changed[i]);
                AssetDatabase.ImportAsset(changed[i], ImportAssetOptions.ForceUpdate);
            }
        }

        /// <returns>Whether the file has to be imported again.</returns>
        private static bool Connect(string path)
        {
            if (!(AssetImporter.GetAtPath(path) is ModelImporter importer))
            {
                throw new InvalidDataException("Unity did not import it as a model.");
            }

            if (importer.materialImportMode == ModelImporterMaterialImportMode.None)
            {
                return false;
            }

            // A name is either still a material inside the file or connected already.
            Dictionary<AssetImporter.SourceAssetIdentifier, Object> known = importer.GetExternalObjectMap();
            IEnumerable<string> inside = AssetDatabase.LoadAllAssetsAtPath(path).OfType<Material>()
                .Where(AssetDatabase.IsSubAsset).Select(material => material.name);
            IEnumerable<string> connected = known.Keys.Where(key => key.type == typeof(Material)).Select(key => key.name);
            bool isChanged = false;
            foreach (string name in inside.Union(connected).ToArray())
            {
                var key = new AssetImporter.SourceAssetIdentifier(typeof(Material), name);
                Material material = BuildPaths.Load<Material>(BuildPaths.Material(name));
                if (!known.TryGetValue(key, out Object current) || current != material)
                {
                    importer.AddRemap(key, material);
                    isChanged = true;
                }
            }

            return isChanged;
        }
    }
}
