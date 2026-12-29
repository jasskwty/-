using System.IO;
using System.Linq;
using UnityEditor;
using UnityEngine;

namespace CrimeEngine.Editor
{
    /// <summary>Small helpers for the objects inside imported models.</summary>
    internal static class Models
    {
        /// <summary>An object somewhere below a root, by its name.</summary>
        public static Transform Find(Transform root, string name, bool isRequired)
        {
            Transform found = root.GetComponentsInChildren<Transform>(true).FirstOrDefault(child => child != root && child.name == name);
            return found != null || !isRequired ? found : throw new InvalidDataException(root.name + " has no object named " + name + ".");
        }

        /// <summary>The box around all renderers, in the space of the world.</summary>
        public static Bounds Measure(GameObject root)
        {
            Renderer[] renderers = root.GetComponentsInChildren<Renderer>(true);
            if (renderers.Length == 0)
            {
                throw new InvalidDataException(root.name + " has nothing to show.");
            }

            Bounds bounds = renderers[0].bounds;
            foreach (Renderer renderer in renderers)
            {
                bounds.Encapsulate(renderer.bounds);
            }

            return bounds;
        }

        /// <summary>A new object below a parent, at its origin.</summary>
        public static Transform Child(Transform parent, string name)
        {
            Transform child = new GameObject(name).transform;
            child.SetParent(parent, false);
            return child;
        }

        /// <summary>Adds a file from Blender to the open scene. The instance stays connected with the file.</summary>
        public static Transform Add(string path, Transform parent)
        {
            var instance = (GameObject)PrefabUtility.InstantiatePrefab(BuildPaths.Load<GameObject>(path), parent);
            instance.name = Path.GetFileNameWithoutExtension(path);
            return instance.transform;
        }

        public static void SetLayer(Transform root, int layer)
        {
            foreach (Transform child in root.GetComponentsInChildren<Transform>(true))
            {
                child.gameObject.layer = layer;
            }
        }

        /// <summary>The mesh of an object, however it is drawn.</summary>
        public static Mesh MeshOf(Transform item)
        {
            if (item.TryGetComponent(out MeshFilter filter))
            {
                return filter.sharedMesh;
            }

            return item.TryGetComponent(out SkinnedMeshRenderer skinned) ? skinned.sharedMesh : null;
        }
    }
}
