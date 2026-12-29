using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;
using CrimeEngine.Gameplay;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;
using Object = UnityEngine.Object;

namespace CrimeEngine.Editor
{
    /// <summary>Makes a prefab of every item of evidence and lists all of them in one library.</summary>
    internal static class EvidenceStep
    {
        public const string Library = BuildPaths.Libraries + "/EvidenceLibrary.asset";
        private const string Prefabs = BuildPaths.Prefabs + "/Evidence";

        /// <summary>Stands between a model and the spot it is made for, in the names of files.</summary>
        private const string SpotMark = "__";

        /// <summary>Nothing is harder to point at than a box of this size, not even a hair.</summary>
        private const float SmallestSide = 0.06f;

        public static void Run(BuildLog log, Action<float> progress)
        {
            var table = DescriptionReader.Read<MaterialTable>(BuildPaths.MaterialTable);
            BuildPaths.EnsureFolder(Prefabs);
            string[] files = BuildPaths.Files(BuildPaths.Evidence, ".fbx");
            var entries = new List<EvidenceLibrary.Entry>();
            for (int i = 0; i < files.Length; i++)
            {
                string file = files[i];
                string name = Path.GetFileNameWithoutExtension(file);
                progress(i / (float)files.Length);
                log.Try("Evidence " + name, () =>
                {
                    CheckName(name);
                    entries.Add(new EvidenceLibrary.Entry { ModelId = name, Prefab = CreateItem(name, file, table) });
                });
            }

            foreach (string missing in EvidenceModels.All.Where(id => entries.All(entry => entry.ModelId != id)))
            {
                log.Error("The case generator uses the evidence model " + missing + ", but there is no file for it.");
            }

            var library = BuildPaths.LoadOrCreate<EvidenceLibrary>(Library);
            library.entries = entries.ToArray();
            log.Try("Evidence marker", () => library.marker = CreateMarker());
            EditorUtility.SetDirty(library);
            AssetDatabase.SaveAssets();
        }

        private static void CheckName(string name)
        {
            string[] parts = name.Split(new[] { SpotMark }, StringSplitOptions.None);
            bool isKnown = EvidenceModels.All.Contains(parts[0]) && (parts.Length == 1 || Enum.TryParse(parts[1], out AnchorKind _));
            if (!isKnown)
            {
                throw new InvalidDataException("No case ever asks for this model.");
            }
        }

        private static GameObject CreateItem(string name, string file, MaterialTable table)
        {
            var root = new GameObject(name);
            try
            {
                Transform model = Models.Add(file, root.transform);
                foreach (Renderer renderer in root.GetComponentsInChildren<Renderer>())
                {
                    if (MaterialStep.IsClear(renderer))
                    {
                        renderer.shadowCastingMode = ShadowCastingMode.Off;
                    }

                    if (MaterialStep.IsReactive(renderer, table))
                    {
                        renderer.renderingLayerMask = GameLayers.UvReactive;
                    }
                }

                AddDetail(root.transform, model);
                AddCollider(root);

                // A crate is a piece of furniture as well. Everything else may lie in the way without stopping anybody.
                Models.SetLayer(root.transform, name == EvidenceModels.CargoCrate ? 0 : GameLayers.Evidence);
                return PrefabUtility.SaveAsPrefabAsset(root, Prefabs + "/" + name + ".prefab");
            }
            finally
            {
                Object.DestroyImmediate(root);
            }
        }

        private static GameObject CreateMarker()
        {
            var root = new GameObject("Marker");
            try
            {
                Models.Add(BuildPaths.Tools + "/MarkerTent.fbx", root.transform);
                return PrefabUtility.SaveAsPrefabAsset(root, Prefabs + "/Marker.prefab");
            }
            finally
            {
                Object.DestroyImmediate(root);
            }
        }

        /// <summary>
        /// Blender marks the telling side with two points, because only the places of empties survive the export. The game
        /// wants one transform that looks away from the surface.
        /// </summary>
        private static void AddDetail(Transform root, Transform model)
        {
            Transform from = Models.Find(model, "Detail", false);
            if (from == null)
            {
                return;
            }

            Vector3 direction = (Models.Find(model, "Detail_F", true).position - from.position).normalized;
            Transform detail = Models.Child(root, "Detail");
            detail.SetPositionAndRotation(from.position, Quaternion.LookRotation(direction, Mathf.Abs(direction.y) > 0.9f ? Vector3.forward : Vector3.up));
        }

        private static void AddCollider(GameObject root)
        {
            Bounds bounds = Models.Measure(root);
            Vector3 size = Vector3.Max(bounds.size, Vector3.one * SmallestSide);

            // Flat things grow upwards, away from the surface they lie on.
            var collider = root.AddComponent<BoxCollider>();
            collider.size = size;
            collider.center = new Vector3(bounds.center.x, bounds.min.y + size.y * 0.5f, bounds.center.z);
        }
    }
}
