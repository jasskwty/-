using System;
using System.Collections.Generic;
using UnityEngine;

namespace CrimeEngine.Characters
{
    public enum Side
    {
        Left,
        Right
    }

    /// <summary>An arm or a leg: two bones and the hand or foot at the end.</summary>
    public sealed class Limb
    {
        public Limb(Transform upper, Transform lower, Transform end)
        {
            Upper = upper;
            Lower = lower;
            End = end;
        }

        public Transform Upper { get; }

        public Transform Lower { get; }

        public Transform End { get; }
    }

    /// <summary>
    /// The bones of a character by meaning. The prefab faces along its own forward axis. The bones themselves may point
    /// anywhere, because every system here turns them in world space.
    /// </summary>
    public sealed class CharacterRig
    {
        private readonly Dictionary<string, Transform> _nodes = new Dictionary<string, Transform>();
        private readonly Transform _faceOrigin;
        private readonly Transform _faceForward;
        private readonly Transform _faceUp;

        public CharacterRig(Transform root)
        {
            Root = root;
            foreach (Transform node in root.GetComponentsInChildren<Transform>(true))
            {
                _nodes[node.name] = node;
            }

            Hips = Require("pelvis");
            Spine = Require("spine_01");
            Chest = Require("spine_03");
            Neck = Require("neck_01");
            Head = Require("head");
            LeftShoulder = Require("clavicle_l");
            RightShoulder = Require("clavicle_r");
            LeftArm = new Limb(Require("upperarm_l"), Require("lowerarm_l"), Require("hand_l"));
            RightArm = new Limb(Require("upperarm_r"), Require("lowerarm_r"), Require("hand_r"));
            LeftLeg = new Limb(Require("thigh_l"), Require("calf_l"), Require("foot_l"));
            RightLeg = new Limb(Require("thigh_r"), Require("calf_r"), Require("foot_r"));
            _faceOrigin = Require("Face_Origin");
            _faceForward = Require("Face_Forward");
            _faceUp = Require("Face_Up");
        }

        public Transform Root { get; }

        public Transform Hips { get; }

        public Transform Spine { get; }

        public Transform Chest { get; }

        public Transform Neck { get; }

        public Transform Head { get; }

        public Transform LeftShoulder { get; }

        public Transform RightShoulder { get; }

        public Limb LeftArm { get; }

        public Limb RightArm { get; }

        public Limb LeftLeg { get; }

        public Limb RightLeg { get; }

        /// <summary>The point between the eyes.</summary>
        public Vector3 FacePosition => _faceOrigin.position;

        /// <summary>Where the face points right now.</summary>
        public Quaternion FaceRotation => Quaternion.LookRotation(_faceForward.position - _faceOrigin.position, _faceUp.position - _faceOrigin.position);

        /// <summary>Null when the character has no such node.</summary>
        public Transform Find(string name)
        {
            return _nodes.TryGetValue(name, out Transform node) ? node : null;
        }

        private Transform Require(string name)
        {
            return Find(name) ?? throw new InvalidOperationException(Root.name + " has no bone named " + name + ".");
        }
    }
}
