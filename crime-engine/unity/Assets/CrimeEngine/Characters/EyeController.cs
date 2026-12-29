using UnityEngine;

namespace CrimeEngine.Characters
{
    /// <summary>
    /// Moves the eyes the way living eyes move: short jumps between fixations, a triangle over the face of the person
    /// they talk to, and glances away that become longer and more frequent when the speaker avoids contact.
    /// </summary>
    public sealed class EyeController
    {
        private const float MaxYaw = 32f;
        private const float MaxPitch = 22f;
        private const float DegreesPerSecond = 420f;

        private readonly CharacterRig _rig;
        private readonly Eye _left;
        private readonly Eye _right;
        private Vector2 _angles;
        private Vector2 _offset;
        private Vector2 _away;
        private float _nextFixation;
        private float _awayUntil;
        private float _nextDecision;

        /// <param name="rig">The character.</param>
        /// <param name="left">Eyeball whose pivot is its centre.</param>
        /// <param name="right">Eyeball whose pivot is its centre.</param>
        public EyeController(CharacterRig rig, Transform left, Transform right)
        {
            _rig = rig;
            Quaternion face = Quaternion.Inverse(rig.FaceRotation);
            _left = new Eye(left, face * left.rotation);
            _right = new Eye(right, face * right.rotation);
        }

        /// <summary>Share of the time spent looking somewhere else, 0 to 1.</summary>
        public float Aversion { get; set; } = 0.15f;

        /// <summary>A frozen person stares.</summary>
        public bool IsFrozen { get; set; }

        /// <summary>Right and up are positive, -1 to 1. The eyelids follow it.</summary>
        public Vector2 Look => new Vector2(_angles.x / MaxYaw, -_angles.y / MaxPitch);

        /// <summary>True in the frame a large jump begins. People often blink then.</summary>
        public bool JustJumped { get; private set; }

        public bool IsLookingAway => Time.time < _awayUntil;

        /// <summary>Glances away at once.</summary>
        public void LookAway(float seconds)
        {
            _awayUntil = Time.time + seconds;
            float side = Random.value < 0.5f ? -1f : 1f;

            // Down and to the side is the usual escape. Up is rarer and looks like searching for words.
            _away = new Vector2(side * Random.Range(14f, 27f), Random.value < 0.75f ? Random.Range(6f, 16f) : Random.Range(-12f, -5f));
            _nextFixation = 0f;
        }

        /// <param name="target">The eyes of the person in front.</param>
        /// <param name="deltaTime">Seconds since the last frame.</param>
        public void Tick(Vector3 target, float deltaTime)
        {
            float now = Time.time;
            JustJumped = false;
            if (!IsFrozen && now >= _nextDecision)
            {
                // Long looks away are rare for an open person and normal for one who avoids contact.
                float glance = Random.Range(0.5f, 1.1f) + 1.4f * Aversion * Random.value;
                float contact = glance * (1f - Aversion) / Mathf.Max(0.05f, Aversion);
                _nextDecision = now + glance + contact * Random.Range(0.6f, 1.4f);
                if (now >= _awayUntil && Random.value < 0.35f + Aversion)
                {
                    LookAway(glance);
                }
            }

            if (now >= _nextFixation)
            {
                _nextFixation = now + (IsFrozen ? 2.5f : Random.Range(0.25f, 1.6f));
                _offset = IsLookingAway ? Random.insideUnitCircle * 2.5f : FacePoint();
            }

            Quaternion face = _rig.FaceRotation;
            Vector3 local = Quaternion.Inverse(face) * (target - _rig.FacePosition);
            var toTarget = new Vector2(Mathf.Atan2(local.x, local.z), -Mathf.Atan2(local.y, new Vector2(local.x, local.z).magnitude)) * Mathf.Rad2Deg;
            Vector2 wanted = (IsLookingAway ? _away : toTarget) + _offset;
            wanted = new Vector2(Mathf.Clamp(wanted.x, -MaxYaw, MaxYaw), Mathf.Clamp(wanted.y, -MaxPitch, MaxPitch));
            JustJumped = (wanted - _angles).magnitude > 14f;
            _angles = Vector2.MoveTowards(_angles, wanted, DegreesPerSecond * deltaTime);

            // Both eyes meet on a near target.
            float distance = Mathf.Max(0.25f, local.magnitude);
            float converge = IsLookingAway ? 0f : Mathf.Atan2(0.032f, distance) * Mathf.Rad2Deg;
            _left.Turn(face, _angles + new Vector2(converge, 0f));
            _right.Turn(face, _angles - new Vector2(converge, 0f));
        }

        /// <summary>The gaze wanders between the eyes and the mouth of the other person.</summary>
        private static Vector2 FacePoint()
        {
            float choice = Random.value;
            Vector2 point = choice < 0.4f ? new Vector2(-1.1f, 0f) : choice < 0.8f ? new Vector2(1.1f, 0f) : new Vector2(0f, 2.2f);
            return point + Random.insideUnitCircle * 0.3f;
        }

        private readonly struct Eye
        {
            private readonly Transform _ball;
            private readonly Quaternion _rest;

            public Eye(Transform ball, Quaternion rest)
            {
                _ball = ball;
                _rest = rest;
            }

            public void Turn(Quaternion face, Vector2 angles)
            {
                _ball.rotation = face * Quaternion.Euler(angles.y, angles.x, 0f) * _rest;
            }
        }
    }
}
