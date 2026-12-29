using System;
using System.Collections.Generic;
using UnityEngine;

namespace CrimeEngine.Characters
{
    /// <summary>How an arm holds something.</summary>
    [Serializable]
    public struct ArmPose
    {
        [Range(0f, 1f), Tooltip("How far the fingers close. 0 is a flat hand, 1 a fist.")] public float Curl;
        [Range(0f, 1f), Tooltip("How far the thumb closes across the palm.")] public float Thumb;
        [Tooltip("Where the elbow points: right, up and forward.")] public Vector3 Elbow;

        public ArmPose(float curl, float thumb)
        {
            Curl = curl;
            Thumb = thumb;
            Elbow = new Vector3(0.6f, -1f, 0f);
        }
    }

    /// <summary>Turns a hand and closes its fingers around something.</summary>
    public sealed class HandGrip
    {
        private const float ForearmShare = 0.5f;

        private static readonly string[] Fingers = { "thumb", "index", "middle", "ring", "pinky" };
        private static readonly float[] FingerDegrees = { 62f, 78f, 48f };
        private static readonly float[] ThumbDegrees = { 26f, 52f, 62f };

        private readonly List<Joint> _joints = new List<Joint>();
        private readonly Transform _hand;
        private readonly Transform _forearm;
        private readonly Quaternion _offset;
        private readonly Quaternion _straight;

        public HandGrip(CharacterRig rig, Side side)
        {
            string suffix = side == Side.Left ? "_l" : "_r";
            Limb arm = side == Side.Left ? rig.LeftArm : rig.RightArm;
            _hand = arm.End;
            _forearm = arm.Lower;
            _straight = Quaternion.Inverse(_forearm.rotation) * _hand.rotation;
            _offset = Quaternion.identity;
            Vector3 wrist = _hand.position;
            Transform index = rig.Find("index_01" + suffix);
            Transform pinky = rig.Find("pinky_01" + suffix);
            if (index == null || pinky == null)
            {
                return;
            }

            // The two sides of a hand mirror each other, so the palm is on the opposite side of the same product.
            Vector3 palm = Vector3.Cross(index.position - wrist, pinky.position - wrist).normalized * (side == Side.Left ? 1f : -1f);
            Vector3 fingers = (index.position + pinky.position) * 0.5f - wrist;
            _offset = Quaternion.Inverse(Quaternion.LookRotation(fingers, -palm)) * _hand.rotation;

            // Fingers close towards the palm, the thumb across it.
            Vector3 across = ((pinky.position - index.position).normalized + palm * 0.25f).normalized;
            foreach (string finger in Fingers)
            {
                bool isThumb = finger == "thumb";
                for (int joint = 1; joint <= 3; joint++)
                {
                    Transform bone = rig.Find(finger + "_0" + joint + suffix);
                    if (bone == null)
                    {
                        continue;
                    }

                    Transform next = joint < 3 ? rig.Find(finger + "_0" + (joint + 1) + suffix) : null;
                    Vector3 direction = next != null ? next.position - bone.position : bone.position - bone.parent.position;
                    Vector3 axis = Vector3.Cross(direction, isThumb ? across : palm).normalized;
                    float degrees = isThumb ? ThumbDegrees[joint - 1] : FingerDegrees[joint - 1];
                    _joints.Add(new Joint(bone, bone.localRotation, bone.parent.InverseTransformDirection(axis), degrees, isThumb));
                }
            }
        }

        /// <summary>0 is a flat hand, 1 a fist.</summary>
        public float Curl { get; set; }

        /// <summary>0 is a thumb at rest, 1 lays it across the palm.</summary>
        public float Thumb { get; set; }

        /// <summary>0 leaves the fingers to the animation.</summary>
        public float Weight { get; set; }

        /// <summary>Turns the hand without knowing how its bone is oriented.</summary>
        /// <param name="rotation">Forward is where the fingers point, up is the back of the hand.</param>
        /// <param name="weight">0 to 1.</param>
        public void Orient(Quaternion rotation, float weight)
        {
            Quaternion wanted = Quaternion.Slerp(_hand.rotation, rotation * _offset, weight);

            // The forearm takes over a share of the twist. The skin of the wrist would look wrung otherwise.
            Vector3 axis = (_hand.position - _forearm.position).normalized;
            Quaternion turn = wanted * Quaternion.Inverse(_forearm.rotation * _straight);
            float twist = 2f * Mathf.Atan2(Vector3.Dot(new Vector3(turn.x, turn.y, turn.z), axis), turn.w) * Mathf.Rad2Deg;
            _forearm.rotation = Quaternion.AngleAxis(Mathf.DeltaAngle(0f, twist) * ForearmShare * weight, axis) * _forearm.rotation;
            _hand.rotation = wanted;
        }

        public void Tick()
        {
            if (Weight <= 0f)
            {
                return;
            }

            foreach (Joint joint in _joints)
            {
                Quaternion bent = Quaternion.AngleAxis(joint.Degrees * (joint.IsThumb ? Thumb : Curl), joint.Axis) * joint.Rest;
                joint.Bone.localRotation = Quaternion.Slerp(joint.Bone.localRotation, bent, Weight);
            }
        }

        private readonly struct Joint
        {
            public Joint(Transform bone, Quaternion rest, Vector3 axis, float degrees, bool isThumb)
            {
                Bone = bone;
                Rest = rest;
                Axis = axis;
                Degrees = degrees;
                IsThumb = isThumb;
            }

            public Transform Bone { get; }

            public Quaternion Rest { get; }

            public Vector3 Axis { get; }

            public float Degrees { get; }

            public bool IsThumb { get; }
        }
    }
}
