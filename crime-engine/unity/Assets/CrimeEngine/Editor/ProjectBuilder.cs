using System;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace CrimeEngine.Editor
{
    /// <summary>
    /// Turns the exported files into a game that can be played: one click makes the render pipeline, materials, prefabs,
    /// libraries and all scenes. Running it again brings everything up to date without breaking references.
    /// </summary>
    public static class ProjectBuilder
    {
        private const string Menu = "Crime Engine/";
        private const string Title = "Crime Engine AI";

        /// <summary>One part of the build. Weight is its rough share of the time.</summary>
        private readonly struct Step
        {
            public readonly string Name;
            public readonly float Weight;
            public readonly Action<BuildLog, Action<string, float>> Work;

            public Step(string name, float weight, Action<BuildLog, Action<string, float>> work)
            {
                Name = name;
                Weight = weight;
                Work = work;
            }
        }

        private static readonly Step[] Steps =
        {
            new Step("Render pipeline", 1f, (log, _) => PipelineStep.Run()),
            new Step("Materials", 3f, (log, progress) => MaterialStep.Run(log, value => progress(string.Empty, value))),
            new Step("Models", 6f, (log, progress) => ModelStep.Run(log, value => progress(string.Empty, value))),
            new Step("Evidence", 2f, (log, progress) => EvidenceStep.Run(log, value => progress(string.Empty, value))),
            new Step("People", 2f, (log, progress) => CharacterStep.Run(log, value => progress(string.Empty, value))),
            new Step("Sound", 1f, (log, _) => AudioStep.Run(log)),
            new Step("Interface", 1f, (log, _) => InterfaceStep.Run(log)),
            new Step("Places", 8f, PlaceStep.Run),
            new Step("Game", 1f, (log, _) => GameStep.Run(log)),
            new Step("Scene list", 0.2f, (log, _) => SceneListStep.Run()),
            new Step("Check", 3f, (log, progress) => ProjectCheck.Run(log, value => progress(string.Empty, value)))
        };

        /// <summary>True as soon as the game has been built once.</summary>
        public static bool IsBuilt => AssetDatabase.LoadAssetAtPath<SceneAsset>(BuildPaths.GameScene) != null;

        [MenuItem(Menu + "Build Everything", false, 0)]
        public static void BuildEverything()
        {
            if (EditorApplication.isPlayingOrWillChangePlaymode || !EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())
            {
                return;
            }

            BuildLog log = Run(Steps);
            if (log == null)
            {
                EditorUtility.DisplayDialog(Title, "أُوقف البناء. يمكنك تشغيله من جديد في أي وقت من القائمة Crime Engine.", "حسناً");
                return;
            }

            if (IsBuilt)
            {
                EditorSceneManager.OpenScene(BuildPaths.GameScene);
            }

            string message = log.ErrorCount == 0
                ? "اكتمل بناء اللعبة. اضغط زر التشغيل في Unity لتبدأ أول قضية."
                : "انتهى البناء مع " + log.ErrorCount + " من الأخطاء. التفاصيل في نافذة Console.";
            EditorUtility.DisplayDialog(Title, message, "حسناً");
        }

        [MenuItem(Menu + "Build Everything", true)]
        private static bool CanBuild()
        {
            return !EditorApplication.isPlayingOrWillChangePlaymode;
        }

        [MenuItem(Menu + "Check Project", false, 20)]
        public static void CheckProject()
        {
            if (EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo())
            {
                Run(Steps[Steps.Length - 1]);
            }
        }

        /// <summary>
        /// For the command line: -batchmode -quit -executeMethod CrimeEngine.Editor.ProjectBuilder.BuildFromCommandLine.
        /// The exit code is 1 when something could not be built.
        /// </summary>
        public static void BuildFromCommandLine()
        {
            BuildLog log = Run(Steps);
            if (log == null || log.ErrorCount > 0)
            {
                EditorApplication.Exit(1);
            }
        }

        /// <returns>What happened, or null when somebody stopped the build.</returns>
        private static BuildLog Run(params Step[] steps)
        {
            var log = new BuildLog();
            float total = 0f;
            foreach (Step step in steps)
            {
                total += step.Weight;
            }

            double start = EditorApplication.timeSinceStartup;
            float done = 0f;
            try
            {
                foreach (Step step in steps)
                {
                    float before = done;
                    Report(step.Name, before / total);
                    log.Try(step.Name, () => step.Work(log, (detail, value) =>
                        Report(detail.Length > 0 ? step.Name + ": " + detail : step.Name, (before + step.Weight * value) / total)));
                    done += step.Weight;
                }
            }
            catch (OperationCanceledException)
            {
                return null;
            }
            finally
            {
                EditorUtility.ClearProgressBar();
                AssetDatabase.SaveAssets();
            }

            string summary = "[Crime Engine] Finished in " + (EditorApplication.timeSinceStartup - start).ToString("0") + " s with " + log.Summary();
            if (log.ErrorCount > 0)
            {
                Debug.LogWarning(summary);
            }
            else
            {
                Debug.Log(summary);
            }

            return log;
        }

        private static void Report(string text, float value)
        {
            if (Application.isBatchMode)
            {
                return;
            }

            if (EditorUtility.DisplayCancelableProgressBar(Title, text, value))
            {
                throw new OperationCanceledException();
            }
        }
    }
}
