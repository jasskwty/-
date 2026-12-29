using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace CrimeEngine.Editor
{
    /// <summary>Opens every scene of the game and looks for whatever would only fail while somebody plays.</summary>
    internal static class ProjectCheck
    {
        private const string BrokenShader = "Hidden/InternalErrorShader";

        /// <summary>References that may be empty, because the class that has them can do without.</summary>
        private static readonly HashSet<string> Optional = new HashSet<string>
        {
            "Place.suspectSeat", "Place.detectiveSeat", "Place.evidencePoints.Cover", "Place.evidencePoints.Outside", "Openable.part", "Openable.shape",
            "TensionPulse.clock", "FlickeringLight.tube", "InterfaceRoot.assets.sprites"
        };

        private static readonly Regex ArrayIndex = new Regex(@"\.Array\.data\[\d+\]", RegexOptions.CultureInvariant);

        /// <param name="log">Receives everything that is wrong.</param>
        /// <param name="progress">Told how far the check is, from 0 to 1.</param>
        public static void Run(BuildLog log, Action<float> progress)
        {
            string[] scenes = SceneListStep.Scenes;
            for (int i = 0; i < scenes.Length; i++)
            {
                progress(i / (float)scenes.Length);
                string path = scenes[i];
                if (!File.Exists(path))
                {
                    log.Error(path + " is missing.");
                    continue;
                }

                log.Try("Check " + path, () => Check(EditorSceneManager.OpenScene(path, OpenSceneMode.Single), log));
            }
        }

        private static void Check(Scene scene, BuildLog log)
        {
            foreach (GameObject root in scene.GetRootGameObjects())
            {
                foreach (Component component in root.GetComponentsInChildren<Component>(true))
                {
                    if (component == null)
                    {
                        log.Error(scene.name + " has a component whose script is missing below " + root.name + ".");
                    }
                    else if (component is Renderer renderer)
                    {
                        CheckMaterials(scene, renderer, log);
                    }
                    else if (component is MonoBehaviour && component.GetType().Namespace?.StartsWith("CrimeEngine", StringComparison.Ordinal) == true)
                    {
                        CheckReferences(scene, component, log);
                    }
                }
            }
        }

        private static void CheckMaterials(Scene scene, Renderer renderer, BuildLog log)
        {
            Material[] materials = renderer.sharedMaterials;
            if (materials.Length == 0 || materials.Any(material => material == null))
            {
                log.Error(scene.name + ": " + renderer.name + " has a surface without a material.");
            }
            else if (materials.Any(material => material.shader == null || material.shader.name == BrokenShader))
            {
                log.Error(scene.name + ": " + renderer.name + " has a material whose shader does not work.");
            }
        }

        private static void CheckReferences(Scene scene, Component component, BuildLog log)
        {
            string type = component.GetType().Name;
            SerializedProperty property = new SerializedObject(component).GetIterator();
            while (property.NextVisible(true))
            {
                if (property.propertyType != SerializedPropertyType.ObjectReference || property.objectReferenceValue != null)
                {
                    continue;
                }

                string path = ArrayIndex.Replace(property.propertyPath, string.Empty);
                if (!Optional.Contains(type + "." + path))
                {
                    log.Error(scene.name + ": " + component.name + " needs a value for " + type + "." + property.propertyPath + ".");
                }
            }
        }
    }
}
