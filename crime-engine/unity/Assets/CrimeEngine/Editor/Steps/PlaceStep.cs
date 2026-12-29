using System;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Editor
{
    /// <summary>Builds a scene from every place that came out of Blender.</summary>
    internal static class PlaceStep
    {
        public static void Run(BuildLog log, Action<string, float> progress)
        {
            var table = DescriptionReader.Read<MaterialTable>(BuildPaths.MaterialTable);
            BuildPaths.EnsureFolder(BuildPaths.Scenes);
            var kinds = (EnvironmentKind[])Enum.GetValues(typeof(EnvironmentKind));
            for (int i = 0; i < kinds.Length; i++)
            {
                EnvironmentKind kind = kinds[i];
                progress(kind.ToString(), i / (float)kinds.Length);
                log.Try("Place " + kind, () => new PlaceBuilder(kind, table, log).Build());
            }
        }
    }
}
