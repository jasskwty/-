using UnityEditor;
using UnityEngine;

namespace CrimeEngine.Editor
{
    /// <summary>Offers to build the game when somebody opens the project for the first time.</summary>
    internal static class FirstStart
    {
        private const string Asked = "CrimeEngine.FirstStart.Asked";

        [InitializeOnLoadMethod]
        private static void Schedule()
        {
            if (!Application.isBatchMode && !SessionState.GetBool(Asked, false))
            {
                EditorApplication.delayCall += Offer;
            }
        }

        private static void Offer()
        {
            if (EditorApplication.isCompiling || EditorApplication.isUpdating)
            {
                EditorApplication.delayCall += Offer;
                return;
            }

            SessionState.SetBool(Asked, true);
            if (ProjectBuilder.IsBuilt || EditorApplication.isPlayingOrWillChangePlaymode)
            {
                return;
            }

            bool shouldBuild = EditorUtility.DisplayDialog(
                "Crime Engine AI",
                "أهلاً بك. لم تُبنَ مشاهد اللعبة بعد.\n\nهل أبنيها الآن؟ يستغرق ذلك عدة دقائق، ويمكنك تشغيله لاحقاً من القائمة:\nCrime Engine ← Build Everything",
                "ابنِ اللعبة",
                "لاحقاً");
            if (shouldBuild)
            {
                ProjectBuilder.BuildEverything();
            }
        }
    }
}
