using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using CrimeEngine.Audio;
using CrimeEngine.Characters;
using CrimeEngine.Gameplay;
using UnityEditor;
using UnityEngine;
using Object = UnityEngine.Object;

namespace CrimeEngine.Editor
{
    /// <summary>
    /// Makes the two bodies all people are dressed from. Each file holds every head, haircut and outfit at once; the
    /// wardrobe shows what a person wears.
    /// </summary>
    internal static class CharacterStep
    {
        public const string Cast = BuildPaths.Libraries + "/CharacterCast.asset";
        private const string Prefabs = BuildPaths.Prefabs + "/Characters";
        private const string PreviewMark = "__preview__";

        /// <summary>Metres from between the eyes down to the lips.</summary>
        private const float MouthDrop = 0.065f;

        /// <summary>
        /// Half the side of a box that holds a person in every posture. The box Unity measures belongs to the pose of the
        /// file, and somebody who sits down or stretches an arm would leave it.
        /// </summary>
        private const float BodyExtent = 1.25f;
        private const float BodyMiddle = 0.95f;

        public static void Run(BuildLog log, Action<float> progress)
        {
            BuildPaths.EnsureFolder(Prefabs);
            var cast = BuildPaths.LoadOrCreate<CharacterCast>(Cast);
            log.Try("Male body", () => cast.male = Create("Male"));
            progress(0.5f);
            log.Try("Female body", () => cast.female = Create("Female"));
            EditorUtility.SetDirty(cast);
            AssetDatabase.SaveAssets();
        }

        private static CharacterActor Create(string name)
        {
            CharacterClips clips = CreateClips(name);
            var root = new GameObject(name);
            try
            {
                Transform model = Models.Add(BuildPaths.Characters + "/" + name + ".fbx", root.transform);
                if (!model.TryGetComponent(out Animator animator))
                {
                    animator = model.gameObject.AddComponent<Animator>();
                }

                animator.applyRootMotion = false;
                animator.cullingMode = AnimatorCullingMode.AlwaysAnimate;
                foreach (SkinnedMeshRenderer renderer in model.GetComponentsInChildren<SkinnedMeshRenderer>(true))
                {
                    Transform space = renderer.rootBone != null ? renderer.rootBone : renderer.transform;
                    renderer.localBounds = new Bounds(space.InverseTransformPoint(Vector3.up * BodyMiddle), Vector3.one * (2f * BodyExtent));
                    renderer.quality = SkinQuality.Bone4;
                    renderer.updateWhenOffscreen = false;
                    renderer.skinnedMotionVectors = true;
                }

                var actor = root.AddComponent<CharacterActor>();
                Wiring.Set(actor, new { animator, clips, mouth = AddMouth(model), solid = GameLayers.SolidMask });
                return PrefabUtility.SaveAsPrefabAsset(root, Prefabs + "/" + name + ".prefab").GetComponent<CharacterActor>();
            }
            finally
            {
                Object.DestroyImmediate(root);
            }
        }

        private static CharacterClips CreateClips(string name)
        {
            string path = BuildPaths.Characters + "/" + name + "_Clips.fbx";
            Dictionary<string, AnimationClip> found = AssetDatabase.LoadAllAssetsAtPath(path).OfType<AnimationClip>()
                .Where(clip => !clip.name.StartsWith(PreviewMark, StringComparison.Ordinal)).ToDictionary(clip => clip.name);
            var entries = new List<CharacterClips.Entry>();
            foreach (BodyClip id in Enum.GetValues(typeof(BodyClip)))
            {
                if (!found.TryGetValue(id.ToString(), out AnimationClip clip))
                {
                    throw new InvalidDataException(path + " has no movement named " + id + ".");
                }

                entries.Add(new CharacterClips.Entry { Id = id, Clip = clip });
            }

            var clips = BuildPaths.LoadOrCreate<CharacterClips>(BuildPaths.Libraries + "/" + name + "Clips.asset");
            clips.entries = entries.ToArray();
            EditorUtility.SetDirty(clips);
            return clips;
        }

        /// <summary>The voice comes from the lips and moves with the head.</summary>
        private static AudioSource AddMouth(Transform model)
        {
            Vector3 eyes = Models.Find(model, "Face_Origin", true).position;
            Vector3 up = (Models.Find(model, "Face_Up", true).position - eyes).normalized;
            Transform mouth = Models.Child(Models.Find(model, "head", true), "Mouth");
            mouth.position = eyes - up * MouthDrop;
            var source = mouth.gameObject.AddComponent<AudioSource>();
            SoundPlayer.MakeSpatial(source, 1f, 14f);
            return source;
        }
    }
}
