using System;
using System.Linq;
using CrimeEngine.Core.Model;
using UnityEditor;

namespace CrimeEngine.Editor
{
    /// <summary>Tells the player build which scenes belong to the game. The first one is what it starts with.</summary>
    internal static class SceneListStep
    {
        /// <summary>All scenes of the project in the order of the build.</summary>
        public static string[] Scenes => ((EnvironmentKind[])Enum.GetValues(typeof(EnvironmentKind)))
            .Select(kind => BuildPaths.Scene(kind.ToString())).Prepend(BuildPaths.GameScene).ToArray();

        public static void Run()
        {
            EditorBuildSettings.scenes = Scenes.Select(path => new EditorBuildSettingsScene(path, true)).ToArray();
        }
    }
}
