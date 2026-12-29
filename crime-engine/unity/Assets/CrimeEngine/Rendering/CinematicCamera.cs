using UnityEngine;

namespace CrimeEngine.Rendering
{
    /// <summary>
    /// The only component that moves the camera. Subjects say where the view should be, this class travels between them
    /// with spherical interpolation and adds the small movements of a hand-held camera.
    /// </summary>
    [DefaultExecutionOrder(1000)]
    [RequireComponent(typeof(Camera))]
    public sealed class CinematicCamera : MonoBehaviour
    {
        private const float ShakeDecay = 2.6f;

        [SerializeField, Range(0f, 1f)] private float handheld = 0.35f;
        [SerializeField] private float handheldDegrees = 0.45f;
        [SerializeField] private float handheldSpeed = 0.55f;

        private Camera _camera;
        private ScreenMood _mood;
        private ICameraSubject _subject;
        private CameraPose _pose;
        private CameraPose _from;
        private float _blendTime;
        private float _blendDuration;
        private float _shake;
        private float _noiseTime;

        public Camera View => _camera;

        public ICameraSubject Subject => _subject;

        /// <summary>0 to 1. An interview uses more of it than a quiet search.</summary>
        public float Handheld
        {
            get => handheld;
            set => handheld = Mathf.Clamp01(value);
        }

        public void Initialize(ScreenMood mood)
        {
            _mood = mood;
            _camera = GetComponent<Camera>();
            _pose = new CameraPose
            {
                Position = transform.position,
                Rotation = transform.rotation,
                FieldOfView = _camera.fieldOfView,
                FocusDistance = 5f
            };
        }

        /// <summary>Moves to another subject. A duration of zero is a hard cut.</summary>
        public void Follow(ICameraSubject subject, float seconds)
        {
            _from = _pose;
            _subject = subject;
            _blendTime = 0f;
            _blendDuration = seconds;
        }

        /// <summary>Adds a jolt. 0.2 is a door, 1 is a gunshot.</summary>
        public void Shake(float strength)
        {
            _shake = Mathf.Min(1f, _shake + strength);
        }

        private void LateUpdate()
        {
            if (_subject == null)
            {
                return;
            }

            float delta = Time.deltaTime;
            CameraPose target = _subject.Evaluate(delta);
            if (_blendTime < _blendDuration)
            {
                _blendTime += delta;
                float t = Mathf.Clamp01(_blendTime / _blendDuration);
                _pose = CameraPose.Blend(_from, target, t * t * t * (t * (t * 6f - 15f) + 10f));
            }
            else
            {
                _pose = target;
            }

            _camera.fieldOfView = _pose.FieldOfView;
            transform.SetPositionAndRotation(_pose.Position, _pose.Rotation * Sway(delta));
            if (_mood != null)
            {
                _mood.FocusDistance = _pose.FocusDistance;
                _mood.Blur = _pose.Blur;
            }
        }

        private Quaternion Sway(float delta)
        {
            _shake = Mathf.Max(0f, _shake - ShakeDecay * _shake * delta - 0.02f * delta);
            _noiseTime += delta * (handheldSpeed + _shake * 18f);

            // A narrow view magnifies every movement, so the sway shrinks with it.
            float degrees = (handheld * handheldDegrees + _shake * _shake * 4f) * _pose.FieldOfView / 60f;
            return Quaternion.Euler(Noise(0f) * degrees, Noise(17.3f) * degrees, Noise(41.9f) * degrees * 0.6f);
        }

        private float Noise(float channel)
        {
            return (Mathf.PerlinNoise(_noiseTime, channel) - 0.5f) * 2f;
        }
    }
}
