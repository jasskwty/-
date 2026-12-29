using CrimeEngine.Audio;
using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>A drawer, a cupboard door, the lid of a safe or the corner of a rug. Items below it stay hidden until it is open.</summary>
    public sealed class Openable : Interactable
    {
        public enum MotionKind
        {
            Slide,
            Turn,

            /// <summary>Follows a blend shape, for cloth that was simulated in Blender.</summary>
            Shape
        }

        private const float UncoveredAt = 0.6f;

        [SerializeField] private MotionKind motion;
        [SerializeField, Tooltip("The part that moves.")] private Transform part;
        [SerializeField, Tooltip("Direction of the slide or axis of the hinge, in the space of the parent of the part.")] private Vector3 axis = Vector3.forward;
        [SerializeField, Tooltip("Metres or degrees.")] private float amount = 0.35f;
        [SerializeField] private SkinnedMeshRenderer shape;
        [SerializeField] private float seconds = 0.8f;
        [SerializeField] private string noun = "الدرج";
        [SerializeField] private SoundId openSound = SoundId.DrawerOpen;
        [SerializeField] private SoundId closeSound = SoundId.DrawerClose;

        private Vector3 _restPosition;
        private Quaternion _restRotation;
        private float _progress;
        private bool _isOpening;

        public override string Prompt => (_isOpening ? "إغلاق " : "فتح ") + noun;

        /// <summary>Open far enough to see what is inside.</summary>
        public bool IsUncovered => Eased >= UncoveredAt;

        private float Eased => Mathf.SmoothStep(0f, 1f, _progress);

        public override void Use(Game game)
        {
            _isOpening = !_isOpening;
            game.Sound.PlayAt(_isOpening ? openSound : closeSound, transform.position);
        }

        /// <summary>Puts it in one of its two states at once.</summary>
        public void Set(bool open)
        {
            _isOpening = open;
            _progress = open ? 1f : 0f;
            Pose();
        }

        private void Awake()
        {
            if (part != null)
            {
                _restPosition = part.localPosition;
                _restRotation = part.localRotation;
            }
        }

        private void Update()
        {
            float target = _isOpening ? 1f : 0f;
            if (Mathf.Approximately(_progress, target))
            {
                return;
            }

            _progress = Mathf.MoveTowards(_progress, target, Time.deltaTime / seconds);
            Pose();
        }

        private void Pose()
        {
            switch (motion)
            {
                case MotionKind.Slide:
                    part.localPosition = _restPosition + axis * (amount * Eased);
                    break;
                case MotionKind.Turn:
                    part.localRotation = Quaternion.AngleAxis(amount * Eased, axis) * _restRotation;
                    break;
                case MotionKind.Shape:
                    shape.SetBlendShapeWeight(0, 100f * Eased);
                    break;
            }
        }
    }
}
