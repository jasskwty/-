using System.Collections.Generic;
using UnityEngine;

namespace CrimeEngine.Characters
{
    /// <summary>Turns a hand and closes its fingers around something.</summary>
    public sealed class HandGrip
    {
        private static readonly string[] Fingers = { "thumb", "index", "middle", "ring", "pinky" };
        private static readonly float[] JointDegrees = { 62f, 78f, 48f };

        private readonly List<Joint> _joints = new List<Joint>();
        private readonly Transform _hand;
        private readonly Quaternion _offset;

        public HandGrip(CharacterRig rig, Side side)
        {
            string suffix = side == Side.Left ? "_l" : "_r";
            _hand = (side == Side.Left ? rig.LeftArm : rig.RightArm).End;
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
            foreach (string finger in Fingers)
            {
                for (int joint = 1; joint <= 3; joint++)
                {
                    Transform bone = rig.Find(finger + "_0" + joint + suffix);
                    Transform next = joint < 3 ? rig.Find(finger + "_0" + (joint + 1) + suffix) : null;
                    Transform previous = bone != null ? bone.parent : null;
                    if (bone == null)
                    {
                        continue;
                    }

                    Vector3 direction = (next != null ? next.position - bone.position : bone.position - previous.position).normalized;
                    Vector3 axis = Vector3.Cross(direction, palm).normalized;
                    float degrees = JointDegrees[joint - 1] * (finger == "thumb" ? 0.45f : 1f);
                    _joints.Add(new Joint(bone, bone.localRotation, previous.InverseTransformDirection(axis), degrees));
                }
            }
        }

        /// <summary>0 is a flat hand, 1 a fist.</summary>
        public float Curl { get; set; }

        /// <summary>0 leaves the fingers to the animation.</summary>
        public float Weight { get; set; }

        /// <summary>Turns the hand without knowing how its bone is oriented.</summary>
        /// <param name="rotation">Forward is where the fingers point, up is the back of the hand.</param>
        /// <param name="weight">0 to 1.</param>
        public void Orient(Quaternion rotation, float weight)
        {
            _hand.rotation = Quaternion.Slerp(_hand.rotation, rotation * _offset, weight);
        }

        public void Tick()
        {
            if (Weight <= 0f)
            {
                return;
            }

            foreach (Joint joint in _joints)
            {
                Quaternion bent = Quaternion.AngleAxis(joint.Degrees * Curl, joint.Axis) * joint.Rest;
                joint.Bone.localRotation = Quaternion.Slerp(joint.Bone.localRotation, bent, Weight);
            }
        }

        private readonly struct Joint
        {
            public Joint(Transform bone, Quaternion rest, Vector3 axis, float degrees)
            {
                Bone = bone;
                Rest = rest;
                Axis = axis;
                Degrees = degrees;
            }

            public Transform Bone { get; }

            public Quaternion Rest { get; }

            public Vector3 Axis { get; }

            public float Degrees { get; }
        }
    }
}
