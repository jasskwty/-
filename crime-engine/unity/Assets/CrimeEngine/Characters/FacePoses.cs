using System;
using System.Collections.Generic;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Staging;

namespace CrimeEngine.Characters
{
    /// <summary>Which shapes make up a feeling, a flash of emotion or a sound.</summary>
    internal static class FacePoses
    {
        public static readonly int ShapeCount = Enum.GetValues(typeof(FaceShape)).Length;

        public static readonly int MouthShapeCount = Enum.GetValues(typeof(MouthShape)).Length;

        private static readonly Dictionary<EmotionKind, float[]> Emotions = new Dictionary<EmotionKind, float[]>
        {
            [EmotionKind.Neutral] = Pose(),
            [EmotionKind.Fear] = Pose(
                (FaceShape.BrowInnerUp, 0.75f), (FaceShape.BrowOuterUpLeft, 0.3f), (FaceShape.BrowOuterUpRight, 0.3f),
                (FaceShape.EyeWideLeft, 0.55f), (FaceShape.EyeWideRight, 0.55f), (FaceShape.MouthStretchLeft, 0.4f),
                (FaceShape.MouthStretchRight, 0.4f), (FaceShape.MouthFrownLeft, 0.15f), (FaceShape.MouthFrownRight, 0.15f), (FaceShape.JawOpen, 0.06f)),
            [EmotionKind.Anger] = Pose(
                (FaceShape.BrowDownLeft, 0.85f), (FaceShape.BrowDownRight, 0.85f), (FaceShape.EyeSquintLeft, 0.35f), (FaceShape.EyeSquintRight, 0.35f),
                (FaceShape.NoseSneerLeft, 0.3f), (FaceShape.NoseSneerRight, 0.3f), (FaceShape.MouthPressLeft, 0.5f), (FaceShape.MouthPressRight, 0.5f),
                (FaceShape.JawForward, 0.2f), (FaceShape.MouthFrownLeft, 0.2f), (FaceShape.MouthFrownRight, 0.2f)),
            [EmotionKind.Contempt] = Pose(
                (FaceShape.MouthSmileLeft, 0.38f), (FaceShape.MouthDimpleLeft, 0.5f), (FaceShape.MouthPressRight, 0.2f), (FaceShape.BrowOuterUpRight, 0.3f),
                (FaceShape.EyeSquintLeft, 0.25f), (FaceShape.EyeSquintRight, 0.25f), (FaceShape.MouthShrugLower, 0.15f)),
            [EmotionKind.Sadness] = Pose(
                (FaceShape.BrowInnerUp, 0.85f), (FaceShape.BrowDownLeft, 0.12f), (FaceShape.BrowDownRight, 0.12f), (FaceShape.MouthFrownLeft, 0.6f),
                (FaceShape.MouthFrownRight, 0.6f), (FaceShape.MouthShrugLower, 0.35f), (FaceShape.EyeBlinkLeft, 0.16f), (FaceShape.EyeBlinkRight, 0.16f),
                (FaceShape.CheekSquintLeft, 0.15f), (FaceShape.CheekSquintRight, 0.15f)),
            [EmotionKind.Surprise] = Pose(
                (FaceShape.BrowInnerUp, 0.8f), (FaceShape.BrowOuterUpLeft, 0.8f), (FaceShape.BrowOuterUpRight, 0.8f), (FaceShape.EyeWideLeft, 0.7f),
                (FaceShape.EyeWideRight, 0.7f), (FaceShape.JawOpen, 0.2f)),
            [EmotionKind.Relief] = Pose(
                (FaceShape.BrowInnerUp, 0.2f), (FaceShape.MouthSmileLeft, 0.16f), (FaceShape.MouthSmileRight, 0.16f), (FaceShape.EyeBlinkLeft, 0.18f),
                (FaceShape.EyeBlinkRight, 0.18f), (FaceShape.JawOpen, 0.04f))
        };

        private static readonly Dictionary<MicroExpressionKind, float[]> Flashes = new Dictionary<MicroExpressionKind, float[]>
        {
            [MicroExpressionKind.LipPress] = Pose(
                (FaceShape.MouthPressLeft, 0.8f), (FaceShape.MouthPressRight, 0.8f), (FaceShape.MouthRollLower, 0.45f), (FaceShape.MouthRollUpper, 0.4f)),
            [MicroExpressionKind.BrowRaise] = Pose(
                (FaceShape.BrowInnerUp, 0.7f), (FaceShape.BrowOuterUpLeft, 0.55f), (FaceShape.BrowOuterUpRight, 0.55f), (FaceShape.EyeWideLeft, 0.25f),
                (FaceShape.EyeWideRight, 0.25f)),
            [MicroExpressionKind.BrowFurrow] = Pose(
                (FaceShape.BrowDownLeft, 0.85f), (FaceShape.BrowDownRight, 0.85f), (FaceShape.EyeSquintLeft, 0.25f), (FaceShape.EyeSquintRight, 0.25f)),
            [MicroExpressionKind.NostrilFlare] = Pose(
                (FaceShape.NoseSneerLeft, 0.55f), (FaceShape.NoseSneerRight, 0.55f), (FaceShape.MouthPressLeft, 0.2f), (FaceShape.MouthPressRight, 0.2f)),
            [MicroExpressionKind.Swallow] = Pose(
                (FaceShape.MouthRollLower, 0.35f), (FaceShape.MouthPucker, 0.18f), (FaceShape.MouthShrugLower, 0.45f), (FaceShape.JawForward, 0.12f)),
            [MicroExpressionKind.Smirk] = Pose((FaceShape.MouthSmileLeft, 0.55f), (FaceShape.MouthDimpleLeft, 0.45f), (FaceShape.CheekSquintLeft, 0.25f)),
            [MicroExpressionKind.Freeze] = Pose((FaceShape.EyeWideLeft, 0.3f), (FaceShape.EyeWideRight, 0.3f), (FaceShape.MouthClose, 0.05f)),
            [MicroExpressionKind.Exhale] = Pose(
                (FaceShape.CheekPuff, 0.3f), (FaceShape.MouthFunnel, 0.3f), (FaceShape.JawOpen, 0.08f), (FaceShape.BrowInnerUp, 0.2f)),
            [MicroExpressionKind.SelfTouch] = Pose((FaceShape.BrowDownLeft, 0.2f), (FaceShape.BrowDownRight, 0.2f), (FaceShape.MouthPressLeft, 0.25f)),
            [MicroExpressionKind.GazeAway] = Pose((FaceShape.MouthPressLeft, 0.12f), (FaceShape.MouthPressRight, 0.12f)),
            [MicroExpressionKind.BlinkBurst] = Pose((FaceShape.EyeSquintLeft, 0.15f), (FaceShape.EyeSquintRight, 0.15f))
        };

        private static readonly Dictionary<MouthShape, float[]> Sounds = new Dictionary<MouthShape, float[]>
        {
            [MouthShape.Rest] = Pose(),
            [MouthShape.Closed] = Pose(
                (FaceShape.MouthPressLeft, 0.45f), (FaceShape.MouthPressRight, 0.45f), (FaceShape.MouthRollLower, 0.25f), (FaceShape.MouthRollUpper, 0.2f)),
            [MouthShape.LipOnTeeth] = Pose(
                (FaceShape.MouthRollLower, 0.6f), (FaceShape.MouthUpperUpLeft, 0.25f), (FaceShape.MouthUpperUpRight, 0.25f), (FaceShape.JawOpen, 0.05f)),
            [MouthShape.TongueBetweenTeeth] = Pose(
                (FaceShape.TongueOut, 0.25f), (FaceShape.JawOpen, 0.13f), (FaceShape.MouthLowerDownLeft, 0.18f), (FaceShape.MouthLowerDownRight, 0.18f)),
            [MouthShape.TongueUp] = Pose(
                (FaceShape.JawOpen, 0.16f), (FaceShape.MouthUpperUpLeft, 0.14f), (FaceShape.MouthUpperUpRight, 0.14f), (FaceShape.MouthLowerDownLeft, 0.18f),
                (FaceShape.MouthLowerDownRight, 0.18f)),
            [MouthShape.Hiss] = Pose(
                (FaceShape.JawOpen, 0.05f), (FaceShape.MouthStretchLeft, 0.25f), (FaceShape.MouthStretchRight, 0.25f), (FaceShape.MouthLowerDownLeft, 0.25f),
                (FaceShape.MouthLowerDownRight, 0.25f), (FaceShape.MouthUpperUpLeft, 0.18f), (FaceShape.MouthUpperUpRight, 0.18f)),
            [MouthShape.Pout] = Pose((FaceShape.MouthFunnel, 0.6f), (FaceShape.JawOpen, 0.08f)),
            [MouthShape.Back] = Pose((FaceShape.JawOpen, 0.22f), (FaceShape.MouthShrugUpper, 0.1f)),
            [MouthShape.Open] = Pose(
                (FaceShape.JawOpen, 0.45f), (FaceShape.MouthLowerDownLeft, 0.2f), (FaceShape.MouthLowerDownRight, 0.2f), (FaceShape.MouthUpperUpLeft, 0.1f),
                (FaceShape.MouthUpperUpRight, 0.1f)),
            [MouthShape.Wide] = Pose(
                (FaceShape.JawOpen, 0.13f), (FaceShape.MouthSmileLeft, 0.25f), (FaceShape.MouthSmileRight, 0.25f), (FaceShape.MouthStretchLeft, 0.25f),
                (FaceShape.MouthStretchRight, 0.25f)),
            [MouthShape.Round] = Pose((FaceShape.MouthPucker, 0.65f), (FaceShape.MouthFunnel, 0.25f), (FaceShape.JawOpen, 0.13f))
        };

        public static float[] Of(EmotionKind emotion)
        {
            return Emotions[emotion];
        }

        public static float[] Of(MicroExpressionKind flash)
        {
            return Flashes[flash];
        }

        public static float[] Of(MouthShape sound)
        {
            return Sounds[sound];
        }

        /// <summary>Whether the shape belongs to the mouth, where speech has to win over feelings.</summary>
        public static bool IsMouth(int shape)
        {
            return shape >= (int)FaceShape.JawForward && shape <= (int)FaceShape.MouthUpperUpRight;
        }

        private static float[] Pose(params (FaceShape Shape, float Weight)[] parts)
        {
            var weights = new float[ShapeCount];
            foreach ((FaceShape shape, float weight) in parts)
            {
                weights[(int)shape] = weight;
            }

            return weights;
        }
    }
}
