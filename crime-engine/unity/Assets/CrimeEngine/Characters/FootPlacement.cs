using UnityEngine;

namespace CrimeEngine.Characters
{
    /// <summary>Keeps both feet on uneven ground and stairs: each leg bends to its own floor and the hips sink to the lower one.</summary>
    public sealed class FootPlacement
    {
        private const float ProbeUp = 0.5f;
        private const float ProbeDown = 0.55f;
        private const float Response = 14f;

        private readonly CharacterRig _rig;
        private readonly LayerMask _ground;
        private readonly Foot _left = new Foot();
        private readonly Foot _right = new Foot();
        private float _hips;

        public FootPlacement(CharacterRig rig, LayerMask ground)
        {
            _rig = rig;
            _ground = ground;
        }

        /// <summary>0 while jumping or sitting, 1 on the ground.</summary>
        public float Weight { get; set; } = 1f;

        public void Tick(float deltaTime)
        {
            float follow = 1f - Mathf.Exp(-Response * deltaTime);
            Probe(_rig.LeftLeg, _left, follow);
            Probe(_rig.RightLeg, _right, follow);
            _hips = Mathf.Lerp(_hips, Mathf.Min(0f, Mathf.Min(_left.Offset, _right.Offset)), follow);

            Vector3 left = _rig.LeftLeg.End.position + Vector3.up * (_left.Offset * Weight);
            Vector3 right = _rig.RightLeg.End.position + Vector3.up * (_right.Offset * Weight);
            _rig.Hips.position += Vector3.up * (_hips * Weight);
            Place(_rig.LeftLeg, _left, left);
            Place(_rig.RightLeg, _right, right);
        }

        private void Probe(Limb leg, Foot foot, float follow)
        {
            Vector3 position = leg.End.position;
            float floor = _rig.Root.position.y;
            var origin = new Vector3(position.x, floor + ProbeUp, position.z);
            bool isHit = Physics.Raycast(origin, Vector3.down, out RaycastHit hit, ProbeUp + ProbeDown, _ground, QueryTriggerInteraction.Ignore);
            foot.Offset = Mathf.Lerp(foot.Offset, isHit ? hit.point.y - floor : 0f, follow);
            foot.Normal = Vector3.Slerp(foot.Normal, isHit ? hit.normal : Vector3.up, follow);

            // A lifted foot is free to swing; only a foot near the ground follows the slope.
            foot.Contact = Mathf.InverseLerp(0.28f, 0.12f, position.y - floor);
        }

        private void Place(Limb leg, Foot foot, Vector3 target)
        {
            TwoBoneIk.Reach(leg, target, _rig.Root.forward, Weight);
            Quaternion slope = Quaternion.FromToRotation(Vector3.up, foot.Normal);
            leg.End.rotation = Quaternion.Slerp(Quaternion.identity, slope, foot.Contact * Weight) * leg.End.rotation;
        }

        private sealed class Foot
        {
            public float Offset { get; set; }

            public Vector3 Normal { get; set; } = Vector3.up;

            public float Contact { get; set; }
        }
    }
}
