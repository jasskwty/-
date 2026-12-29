using System;
using System.IO;
using System.Linq;
using CrimeEngine.Audio;
using UnityEditor;
using UnityEngine;

namespace CrimeEngine.Editor
{
    /// <summary>
    /// Sorts all recordings into one library. The part of a file name before the underscore says what it is, and what
    /// follows tells the variants of one sound apart.
    /// </summary>
    internal static class AudioStep
    {
        public const string Library = BuildPaths.Libraries + "/AudioLibrary.asset";

        public static void Run(BuildLog log)
        {
            var library = BuildPaths.LoadOrCreate<AudioLibrary>(Library);
            ILookup<string, AudioClip> effects = Load("Effects");
            ILookup<string, AudioClip> loops = Load("Loops");
            ILookup<string, AudioClip> music = Load("Music");
            library.sounds = Each<SoundId>().Select(id => new AudioLibrary.SoundEntry { Id = id, Variants = effects[id.ToString()].ToArray() }).ToArray();
            library.loops = Each<LoopId>().Select(id => new AudioLibrary.LoopEntry { Id = id, Clip = loops[id.ToString()].FirstOrDefault() }).ToArray();
            library.stems = Each<MusicStem>().Select(id => new AudioLibrary.StemEntry { Stem = id, Clip = music[id.ToString()].FirstOrDefault() }).ToArray();
            EditorUtility.SetDirty(library);
            AssetDatabase.SaveAssets();

            // The game stays playable without a sound, but somebody should know.
            foreach (AudioLibrary.SoundEntry entry in library.sounds.Where(entry => entry.Variants.Length == 0))
            {
                log.Warning("There is no recording for the sound " + entry.Id + ".");
            }

            foreach (AudioLibrary.LoopEntry entry in library.loops.Where(entry => entry.Clip == null))
            {
                log.Warning("There is no recording for the background " + entry.Id + ".");
            }

            foreach (AudioLibrary.StemEntry entry in library.stems.Where(entry => entry.Clip == null))
            {
                log.Warning("There is no recording for the music " + entry.Stem + ".");
            }
        }

        private static T[] Each<T>() where T : Enum
        {
            return (T[])Enum.GetValues(typeof(T));
        }

        private static ILookup<string, AudioClip> Load(string folder)
        {
            return BuildPaths.Files(BuildPaths.Audio + "/" + folder, ".wav", ".ogg")
                .ToLookup(file => Path.GetFileNameWithoutExtension(file).Split('_')[0], BuildPaths.Load<AudioClip>);
        }
    }
}
