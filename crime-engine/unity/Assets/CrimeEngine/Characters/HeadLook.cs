using UnityEngine;

namespace CrimeEngine.Characters
{
    /// <summary>Turns the neck and the head towards a point, as far as a neck can turn.</summary>
    public sealed class HeadLook
    {
        private const float MaxYaw = 58f;
        private const float MaxPitch = 30f;
        private const float NeckShare = 0.4f;

        private readonly CharacterRig _rig;
        private float _yaw;
        private float _pitch;
        private float _yawSpeed;
        private float _pitchSpeed;

        public HeadLook(CharacterRig rig)
        {
            _rig = rig;
        }

        /// <summary>0 leaves the head to the animation, 1 faces the point fully.</summary>
        public float Weight { get; set; } = 0.75f;

        /// <summary>Seconds the head needs to follow.</summary>
        public float Lag { get; set; } = 0.35f;

        /// <summary>Extra tilt to the side in degrees, for doubt or shame.</summary>
        public float Tilt { get; set; }

        /// <summary>Extra nod in degrees. Positive looks down.</summary>
        public float Nod { get; set; }

        public void Tick(Vector3 target, float deltaTime)
        {
            Vector3 wanted = _rig.Root.InverseTransformDirection(target - _rig.FacePosition);
            Vector3 animated = _rig.Root.InverseTransformDirection(_rig.FaceRotation * Vector3.forward);
            float yaw = Mathf.Clamp(Mathf.DeltaAngle(Yaw(animated), Yaw(wanted)), -MaxYaw, MaxYaw) * Weight;
            float pitch = Mathf.Clamp(Pitch(wanted) - Pitch(animated), -MaxPitch, MaxPitch) * Weight + Nod;
            _yaw = Mathf.SmoothDamp(_yaw, yaw, ref _yawSpeed, Lag, float.PositiveInfinity, deltaTime);
            _pitch = Mathf.SmoothDamp(_pitch, pitch, ref _pitchSpeed, Lag, float.PositiveInfinity, deltaTime);

            Quaternion turn = Quaternion.AngleAxis(_yaw, _rig.Root.up);
            Vector3 right = turn * (_rig.FaceRotation * Vector3.right);
            Vector3 forward = turn * (_rig.FaceRotation * Vector3.forward);
            Quaternion total = Quaternion.AngleAxis(Tilt, forward) * Quaternion.AngleAxis(_pitch, right) * turn;
            _rig.Neck.rotation = Quaternion.Slerp(Quaternion.identity, total, NeckShare) * _rig.Neck.rotation;
            _rig.Head.rotation = Quaternion.Slerp(Quaternion.identity, total, 1f - NeckShare) * _rig.Head.rotation;
        }

        private static float Yaw(Vector3 direction)
        {
            return Mathf.Atan2(direction.x, direction.z) * Mathf.Rad2Deg;
        }

        private static float Pitch(Vector3 direction)
        {
            return -Mathf.Atan2(direction.y, new Vector2(direction.x, direction.z).magnitude) * Mathf.Rad2Deg;
        }
    }
}
