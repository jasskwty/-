using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace CrimeEngine.Editor
{
    /// <summary>Makes the program that players start.</summary>
    internal static class PlayerBuild
    {
        private const string Folder = "Builds/Windows";

        [MenuItem("Crime Engine/Build Windows Player", false, 40)]
        private static void BuildWindows()
        {
            if (!ProjectBuilder.IsBuilt)
            {
                EditorUtility.DisplayDialog("Crime Engine AI", "ابنِ مشاهد اللعبة أولاً من القائمة:\nCrime Engine ← Build Everything", "حسناً");
                return;
            }

            Directory.CreateDirectory(Folder);
            BuildReport report = BuildPipeline.BuildPlayer(new BuildPlayerOptions
            {
                scenes = SceneListStep.Scenes,
                locationPathName = Folder + "/CrimeEngineAI.exe",
                target = BuildTarget.StandaloneWindows64,
                targetGroup = BuildTargetGroup.Standalone
            });
            if (report.summary.result == BuildResult.Succeeded)
            {
                Debug.Log("[Crime Engine] The game is in " + Path.GetFullPath(Folder) + ".");
                EditorUtility.RevealInFinder(report.summary.outputPath);
            }
            else
            {
                Debug.LogError("[Crime Engine] The build ended with " + report.summary.totalErrors + " errors.");
            }
        }
    }
}
