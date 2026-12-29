using CrimeEngine.Audio;
using CrimeEngine.Characters;
using CrimeEngine.Core.Model;
using CrimeEngine.Rendering;
using CrimeEngine.Services;
using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>
    /// The player's body: walking, crouching and looking, through the detective's eyes or over the shoulder. The camera
    /// asks it where the view should be.
    /// </summary>
    [RequireComponent(typeof(CharacterController))]
    public sealed class DetectiveController : MonoBehaviour, ICameraSubject
    {
        private const float WalkSpeed = 1.75f;
        private const float RunSpeed = 3.9f;
        private const float CrouchSpeed = 0.95f;
        private const float StandingHeight = 1.78f;
        private const float CrouchedHeight = 1.05f;
        private const float EyeDrop = 0.13f;
        private const float MaxPitch = 78f;
        private const float StrideMetres = 0.74f;
        private const float ShoulderDistance = 1.9f;
        private const float PushForce = 1.1f;
        private const float TouchSeconds = 0.55f;
        private const float PalmReach = 0.14f;

        /// <summary>The eyes sit in front of the spine. A head that looks down goes further out, past the collar.</summary>
        private const float EyeForward = 0.13f;
        private const float NodForward = 0.10f;
        private const float NodDrop = 0.035f;

        /// <summary>Who crouches and looks at the floor bends over it. The magnifier would not reach it otherwise.</summary>
        private const float LeanDrop = 0.3f;
        private const float LeanForward = 0.12f;
        private const float LeanDegrees = 40f;

        [SerializeField] private CharacterActor actor;
        [SerializeField, Tooltip("A trigger of the size of the body. Curtains give way to it.")] private CapsuleCollider outline;

        private CharacterController _body;
        private GameControls _controls;
        private GameSettings _settings;
        private SoundPlayer _sound;
        private Vector3 _velocity;
        private Vector3 _acceleration;
        private Quaternion _look = Quaternion.identity;
        private float _yaw;
        private float _pitch;
        private float _fall;
        private float _crouch;
        private float _stride;
        private float _bob;
        private float _shoulderDistance = ShoulderDistance;
        private float _fieldOfView;
        private float _touchUntil;
        private bool _isThirdPerson;

        public CharacterActor Actor => actor;

        /// <summary>The space the body takes up, for cloth that it brushes against.</summary>
        public CapsuleCollider Outline => outline;

        /// <summary>False while a screen is open or somebody else has the camera.</summary>
        public bool CanMove { get; set; }

        /// <summary>Degrees of view the active tool asks for, or 0 for the setting of the player.</summary>
        public float ToolFieldOfView { get; set; }

        /// <summary>Slows the mouse, for the magnifier.</summary>
        public float LookScale { get; set; } = 1f;

        public Quaternion LookRotation => _look;

        public Vector3 EyePosition =>
            transform.position + Vector3.up * EyeHeight + Flat(_look * Vector3.forward) * (EyeForward + LeanForward * Lean + NodForward * Nod);

        public float Speed => new Vector2(_velocity.x, _velocity.z).magnitude;

        private float EyeHeight => Mathf.Lerp(StandingHeight, CrouchedHeight, _crouch) - EyeDrop - LeanDrop * Lean - NodDrop * Nod;

        /// <summary>0 to 1 while the head bends down.</summary>
        private float Nod => Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(20f, 75f, _pitch));

        private float Lean => _crouch * Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(15f, 60f, _pitch));

        public void Initialize(GameControls controls, GameSettings settings, SoundPlayer sound)
        {
            _controls = controls;
            _settings = settings;
            _sound = sound;
            _body = GetComponent<CharacterController>();
            _fieldOfView = settings.FieldOfView;
            actor.Dress(new AppearanceSpec
            {
                Gender = Gender.Male, Age = 41, HeadVariant = 1, SkinTone = 1, Outfit = OutfitKind.Suit, Headwear = HeadwearKind.None, ColorVariant = 2
            });
            _settings.Changed += ApplySettings;
            ApplySettings();
        }

        /// <summary>Puts the detective somewhere without passing through the space between.</summary>
        public void Teleport(Transform mark)
        {
            _body.enabled = false;
            transform.SetPositionAndRotation(mark.position, Quaternion.identity);
            _body.enabled = true;
            _yaw = mark.eulerAngles.y;
            _pitch = 0f;
            _look = Quaternion.Euler(0f, _yaw, 0f);
            _velocity = Vector3.zero;
            _fall = 0f;
            _crouch = 0f;
        }

        /// <summary>Stretches the free hand out to something for a moment.</summary>
        public void Touch(Vector3 point)
        {
            Vector3 direction = point - EyePosition;
            if (direction.sqrMagnitude < 1.4f)
            {
                Quaternion hand = Quaternion.LookRotation(direction);
                actor.Reach(point - hand * Vector3.forward * PalmReach, hand, new ArmPose(0.35f, 0.3f));
                _touchUntil = Time.time + TouchSeconds;
            }
        }

        public CameraPose Evaluate(float deltaTime)
        {
            float fieldOfView = ToolFieldOfView > 0f ? ToolFieldOfView : _settings.FieldOfView + (Speed > WalkSpeed + 0.4f ? 4f : 0f);
            _fieldOfView = Mathf.Lerp(_fieldOfView, fieldOfView, 1f - Mathf.Exp(-9f * deltaTime));
            Vector3 eye = EyePosition + _look * new Vector3(Mathf.Sin(_stride * Mathf.PI) * 0.012f, -Mathf.Abs(Mathf.Cos(_stride * Mathf.PI)) * 0.022f, 0f) * _bob;
            Vector3 position = _isThirdPerson && ToolFieldOfView <= 0f ? BehindShoulder(eye, deltaTime) : eye;
            return new CameraPose
            {
                Position = position,
                Rotation = _look,
                FieldOfView = _fieldOfView,
                FocusDistance = MeasureFocus(position),
                Blur = ToolFieldOfView > 0f ? 0.55f : 0.08f
            };
        }

        private static Vector3 Flat(Vector3 direction)
        {
            return new Vector3(direction.x, 0f, direction.z).normalized;
        }

        private void Update()
        {
            if (_controls == null)
            {
                return;
            }

            float delta = Time.deltaTime;
            if (CanMove)
            {
                Turn();
                if (_controls.SwitchView.WasPressedThisFrame())
                {
                    _settings.ThirdPerson = !_settings.ThirdPerson;
                    _settings.Commit();
                }
            }

            _look = Quaternion.Slerp(_look, Quaternion.Euler(_pitch, _yaw, 0f), 1f - Mathf.Exp(-28f * delta));
            Walk(delta);
            if (_touchUntil > 0f && Time.time > _touchUntil)
            {
                _touchUntil = 0f;
                actor.LowerHand();
            }

            actor.LookPoint = EyePosition + _look * Vector3.forward * 4f;
            actor.Move(Speed, _crouch, LeanDegrees * Lean);
        }

        private void Turn()
        {
            Vector2 look = _controls.Look * (_settings.LookSensitivity * LookScale);
            _yaw += look.x;
            _pitch = Mathf.Clamp(_pitch - (_settings.InvertY ? -look.y : look.y), -MaxPitch, MaxPitch);
        }

        private void Walk(float delta)
        {
            Vector2 input = CanMove ? _controls.Move : Vector2.zero;
            bool wantsCrouch = CanMove && _controls.Crouch.IsPressed();
            if (!wantsCrouch && _crouch > 0.05f && !HasHeadroom())
            {
                wantsCrouch = true;
            }

            _crouch = Mathf.MoveTowards(_crouch, wantsCrouch ? 1f : 0f, delta * 4f);
            _body.height = Mathf.Lerp(StandingHeight, CrouchedHeight, _crouch);
            _body.center = Vector3.up * (_body.height * 0.5f);
            outline.height = _body.height;
            outline.center = _body.center;

            float speed = _crouch > 0.5f ? CrouchSpeed : CanMove && _controls.Run.IsPressed() && input.y > 0.2f ? RunSpeed : WalkSpeed;
            Quaternion heading = Quaternion.Euler(0f, _yaw, 0f);
            Vector3 wanted = heading * new Vector3(input.x, 0f, input.y) * speed;
            Vector3 flat = Vector3.SmoothDamp(new Vector3(_velocity.x, 0f, _velocity.z), wanted, ref _acceleration, 0.11f, float.PositiveInfinity, delta);
            _fall = _body.isGrounded ? -2f : _fall + Physics.gravity.y * delta;
            _body.Move(new Vector3(flat.x, _fall, flat.z) * delta);
            _velocity = _body.velocity;
            Step(delta);

            // In third person the body turns to where it goes. Through its own eyes it always faces the view.
            bool keepsHeading = _isThirdPerson && Speed > 0.2f;
            Quaternion facing = keepsHeading ? Quaternion.LookRotation(Flat(_velocity)) : heading;
            transform.rotation = Quaternion.Slerp(transform.rotation, facing, 1f - Mathf.Exp(-(keepsHeading ? 9f : 22f) * delta));
        }

        private void Step(float delta)
        {
            bool isWalking = _body.isGrounded && Speed > 0.25f;
            _bob = Mathf.MoveTowards(_bob, isWalking ? Mathf.Clamp01(Speed / RunSpeed) + 0.4f : 0f, delta * 4f);
            if (!isWalking)
            {
                return;
            }

            float before = _stride;
            _stride += Speed * delta / Mathf.Lerp(StrideMetres, StrideMetres * 1.5f, Mathf.InverseLerp(WalkSpeed, RunSpeed, Speed));
            if (Mathf.Floor(before) < Mathf.Floor(_stride))
            {
                float volume = Mathf.Lerp(0.35f, 0.9f, Speed / RunSpeed) * (1f - 0.55f * _crouch);
                _sound.PlayAt(SurfaceSound.Below(transform.position, GameLayers.SolidMask), transform.position, volume, 0.08f);
            }

            _stride = Mathf.Repeat(_stride, 1000f);
        }

        private bool HasHeadroom()
        {
            Vector3 bottom = transform.position + Vector3.up * CrouchedHeight;
            return !Physics.SphereCast(bottom, 0.2f, Vector3.up, out _, StandingHeight - CrouchedHeight, GameLayers.SolidMask, QueryTriggerInteraction.Ignore);
        }

        private Vector3 BehindShoulder(Vector3 eye, float deltaTime)
        {
            Vector3 shoulder = eye + _look * new Vector3(0.42f, 0.04f, 0f);
            Vector3 back = _look * Vector3.back;
            float free = Physics.SphereCast(shoulder, 0.18f, back, out RaycastHit hit, ShoulderDistance, GameLayers.SolidMask, QueryTriggerInteraction.Ignore)
                ? hit.distance
                : ShoulderDistance;

            // Closing in has to be instant, or the camera would see through the wall.
            _shoulderDistance = free < _shoulderDistance ? free : Mathf.Lerp(_shoulderDistance, free, 1f - Mathf.Exp(-5f * deltaTime));
            return shoulder + back * _shoulderDistance;
        }

        private float MeasureFocus(Vector3 position)
        {
            return Physics.Raycast(position, _look * Vector3.forward, out RaycastHit hit, 12f, GameLayers.UsableMask, QueryTriggerInteraction.Ignore)
                ? Mathf.Max(0.2f, hit.distance)
                : 12f;
        }

        private void ApplySettings()
        {
            _isThirdPerson = _settings.ThirdPerson;
            actor.SetHeadVisible(_isThirdPerson);
        }

        /// <summary>Loose things give way when the detective walks into them.</summary>
        private void OnControllerColliderHit(ControllerColliderHit hit)
        {
            Rigidbody other = hit.rigidbody;
            if (other != null && !other.isKinematic && hit.moveDirection.y > -0.3f)
            {
                other.AddForceAtPosition(Flat(hit.moveDirection) * (PushForce * Speed), hit.point, ForceMode.Impulse);
            }
        }

        private void OnDestroy()
        {
            if (_settings != null)
            {
                _settings.Changed -= ApplySettings;
            }
        }
    }
}
