using CrimeEngine.Characters;
using CrimeEngine.Rendering;
using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>
    /// Films an interview from the detective's chair. The lens closes in as the pressure rises, and a moment that matters
    /// gets an angle of its own.
    /// </summary>
    public sealed class InterviewCamera : ICameraSubject
    {
        public enum Shot
        {
            /// <summary>Across the table, through the eyes of the detective.</summary>
            Seat,

            /// <summary>From the side, for silence and evasion.</summary>
            Profile,

            /// <summary>From below the table edge, for anger and defiance.</summary>
            Low,

            /// <summary>Close to the face, for a lie that falls apart.</summary>
            Close
        }

        private const float EyeHeight = 1.2f;
        private const float LookFreedom = 9f;

        private readonly Transform _seat;
        private readonly CharacterActor _suspect;
        private readonly GameControls _controls;
        private Vector2 _look;
        private Vector3 _face;
        private float _fieldOfView = 36f;
        private float _holdUntil;
        private Shot _shot;

        public InterviewCamera(Transform detectiveSeat, CharacterActor suspect, GameControls controls)
        {
            _seat = detectiveSeat;
            _suspect = suspect;
            _controls = controls;
            _face = suspect.FacePosition;
        }

        /// <summary>0 to 1.</summary>
        public float Tension { get; set; }

        /// <summary>Whether the player may look around a little.</summary>
        public bool CanLook { get; set; }

        /// <summary>Where the suspect sees the detective.</summary>
        public Vector3 DetectiveEyes => _seat.position + Vector3.up * EyeHeight;

        /// <summary>Changes the angle for a while and then returns to the chair.</summary>
        public void Cut(Shot shot, float seconds)
        {
            _shot = shot;
            _holdUntil = Time.time + seconds;
        }

        public CameraPose Evaluate(float deltaTime)
        {
            if (Time.time > _holdUntil)
            {
                _shot = Shot.Seat;
            }

            // The head moves while its owner talks. The operator follows with a small delay.
            _face = Vector3.Lerp(_face, _suspect.FacePosition, 1f - Mathf.Exp(-3.5f * deltaTime));
            if (CanLook)
            {
                _look += _controls.Look * 0.35f;
            }

            _look = Vector2.ClampMagnitude(_look, LookFreedom);
            _look = Vector2.Lerp(_look, Vector2.zero, 1f - Mathf.Exp(-(CanLook ? 0.35f : 2f) * deltaTime));

            Vector3 eyes = DetectiveEyes;
            Vector3 toDetective = eyes - _face;
            toDetective.y = 0f;
            toDetective.Normalize();
            Vector3 side = Vector3.Cross(Vector3.up, toDetective);
            Vector3 position;
            Vector3 aim = _face + Vector3.down * 0.05f;
            float fieldOfView;
            switch (_shot)
            {
                case Shot.Profile:
                    position = _face + toDetective * 0.72f + side * 0.86f + Vector3.up * 0.03f;
                    fieldOfView = 27f;
                    break;
                case Shot.Low:
                    position = _face + toDetective * 1.02f - side * 0.28f + Vector3.down * 0.24f;
                    fieldOfView = 26f;
                    break;
                case Shot.Close:
                    position = _face + toDetective * 0.92f + side * 0.12f;
                    fieldOfView = 21f;
                    break;
                default:
                    position = eyes;
                    aim = Vector3.Lerp(_face + Vector3.down * 0.16f, _face + Vector3.down * 0.04f, Tension);
                    fieldOfView = Mathf.Lerp(35f, 22f, Tension);
                    break;
            }

            _fieldOfView = Mathf.Lerp(_fieldOfView, fieldOfView, 1f - Mathf.Exp(-1.6f * deltaTime));
            Quaternion rotation = Quaternion.LookRotation(aim - position) * Quaternion.Euler(-_look.y, _look.x, 0f);
            return new CameraPose
            {
                Position = position,
                Rotation = rotation,
                FieldOfView = _shot == Shot.Seat ? _fieldOfView : fieldOfView,
                FocusDistance = Vector3.Distance(position, _face),
                Blur = 0.45f + 0.3f * Tension
            };
        }
    }
}
