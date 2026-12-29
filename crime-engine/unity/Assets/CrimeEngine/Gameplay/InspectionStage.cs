using System;
using CrimeEngine.Audio;
using CrimeEngine.Characters;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Rendering;
using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>
    /// A close look at one item. What can be lifted comes to the hand and turns with its own weight. What belongs to the
    /// room stays, and the view moves around it instead.
    /// </summary>
    public sealed class InspectionStage : MonoBehaviour, ICameraSubject
    {
        private const float FieldOfView = 38f;
        private const float LiftSeconds = 0.55f;
        private const float DetailAngle = 38f;
        private const float DetailSeconds = 0.55f;
        private const float AnySideSeconds = 1.3f;
        private const float DegreesPerLook = 3.2f;
        private const float LargestInHand = 0.105f;
        private const float WallMargin = 0.15f;

        /// <summary>The middle of the palm seen from the wrist.</summary>
        private static readonly Vector3 Palm = new Vector3(0f, -0.025f, 0.09f);

        /// <summary>An open hand with its palm up that comes from the lower right.</summary>
        private static readonly Quaternion OpenHand = Quaternion.Euler(-12f, -30f, 178f);
        [SerializeField, Tooltip("A small lamp beside the camera, so that no detail drowns in the dark.")] private Light lamp;

        private GameControls _controls;
        private DetectiveController _detective;
        private SoundPlayer _sound;
        private InvestigationSession _session;
        private EvidenceObject _item;
        private Transform _home;
        private Vector3 _homePosition;
        private Quaternion _homeRotation;
        private Vector3 _eye;
        private Quaternion _view;
        private Quaternion _turn;
        private Vector3 _spin;
        private float _orbitYaw;
        private float _orbitPitch;
        private float _distance;
        private float _wantedDistance;
        private float _lift;
        private float _detailTime;
        private bool _isLifted;
        private bool _isBorrowed;

        /// <summary>The detective has seen what the item has to tell.</summary>
        public event Action<EvidenceView> Examined;

        public bool IsOpen => _item != null;

        public EvidenceView Evidence { get; private set; }

        /// <summary>The item in its scene. Null for a copy from the case file.</summary>
        public EvidenceObject SceneItem => _isBorrowed ? _item : null;

        /// <summary>0 to 1 towards noticing the detail in view.</summary>
        public float DetailProgress { get; private set; }

        public void Initialize(GameControls controls, DetectiveController detective, SoundPlayer sound)
        {
            _controls = controls;
            _detective = detective;
            _sound = sound;
            lamp.enabled = false;
        }

        /// <param name="session">The running case.</param>
        /// <param name="item">An item of the scene, or a copy made for this look.</param>
        /// <param name="evidence">What is known about it.</param>
        /// <param name="isBorrowed">True when the item belongs to the scene and has to go back.</param>
        public void Open(InvestigationSession session, EvidenceObject item, EvidenceView evidence, bool isBorrowed)
        {
            _session = session;
            _item = item;
            _isBorrowed = isBorrowed;
            Evidence = evidence;
            _isLifted = !isBorrowed || !item.StaysInPlace;
            _home = item.transform.parent;
            _homePosition = item.transform.localPosition;
            _homeRotation = item.transform.localRotation;
            _eye = _detective.EyePosition;
            _view = _detective.LookRotation;
            _spin = Vector3.zero;
            _detailTime = 0f;
            _wantedDistance = Mathf.Max(0.24f, item.Radius / Mathf.Tan(FieldOfView * 0.5f * Mathf.Deg2Rad) * 1.25f);
            _distance = _wantedDistance;
            lamp.enabled = true;
            if (_isLifted)
            {
                _lift = isBorrowed ? 0f : 1f;
                _turn = Quaternion.Euler(-28f, 200f, 0f);
                _sound.Play(SoundId.PickUp, 0.7f);
            }
            else
            {
                _lift = 1f;
                AimOrbit();
            }
        }

        /// <summary>Puts the item back where it was, or removes the copy.</summary>
        public void Close()
        {
            if (_item == null)
            {
                return;
            }

            if (_isBorrowed)
            {
                _item.transform.SetParent(_home, false);
                _item.transform.SetLocalPositionAndRotation(_homePosition, _homeRotation);
            }
            else
            {
                Destroy(_item.gameObject);
            }

            _sound.Play(SoundId.PutDown, 0.5f);
            _detective.Actor.LowerHand();
            lamp.enabled = false;
            _item = null;
            Evidence = null;
        }

        /// <summary>Reads the evidence again after a photograph.</summary>
        public void Refresh()
        {
            Evidence = _session.Scene.FindEvidence(Evidence.Id);
        }

        public CameraPose Evaluate(float deltaTime)
        {
            Vector3 position = _eye;
            Quaternion rotation = _view;
            if (_item != null && !_isLifted)
            {
                Vector3 direction = OrbitDirection();
                position = _item.Center + direction * _distance;
                rotation = Quaternion.LookRotation(-direction, Mathf.Abs(direction.y) > 0.98f ? _view * Vector3.up : Vector3.up);
            }

            lamp.transform.SetPositionAndRotation(position + rotation * new Vector3(0.16f, 0.12f, 0f), rotation);
            return new CameraPose { Position = position, Rotation = rotation, FieldOfView = FieldOfView, FocusDistance = _distance, Blur = 0.8f };
        }

        private void Update()
        {
            if (_item == null)
            {
                return;
            }

            float delta = Time.deltaTime;
            Vector2 look = _controls.UseTool.IsPressed() || _controls.IsGamepad ? _controls.Look : Vector2.zero;
            _wantedDistance = Mathf.Clamp(_wantedDistance * (1f - _controls.Zoom * 0.12f), Mathf.Max(0.14f, _item.Radius * 1.4f), Mathf.Max(0.6f, _item.Radius * 5f));
            _distance = Mathf.Lerp(_distance, _wantedDistance, 1f - Mathf.Exp(-10f * delta));
            if (_isLifted)
            {
                Turn(look, delta);
            }
            else
            {
                _orbitYaw += look.x * DegreesPerLook;
                _orbitPitch = Mathf.Clamp(_orbitPitch - look.y * DegreesPerLook, 12f, 86f);
                _distance = Mathf.Min(_distance, FreeDistance());
            }

            if (_isBorrowed && _item.IsAvailable || !_isBorrowed)
            {
                WatchDetail(delta);
            }
        }

        /// <summary>The item keeps turning after the hand has let go. Heavy things are harder to move and to stop.</summary>
        private void Turn(Vector2 look, float delta)
        {
            float weight = Mathf.Lerp(1f, 3.5f, Mathf.InverseLerp(0.03f, 0.4f, _item.Radius));
            Vector3 push = new Vector3(look.y, -look.x, 0f) * (DegreesPerLook * 14f / weight);
            _spin += push;
            _spin *= Mathf.Exp(-(4.5f / weight + (push == Vector3.zero ? 1f : 4f)) * delta);
            _turn = Quaternion.AngleAxis(_spin.magnitude * delta, _spin.normalized) * _turn;
            _lift = Mathf.MoveTowards(_lift, 1f, delta / LiftSeconds);

            float t = Mathf.SmoothStep(0f, 1f, _lift);
            Transform body = _item.transform;
            Quaternion target = _view * _turn;
            Vector3 center = _eye + _view * Vector3.forward * _distance;
            Quaternion rotation = target;
            if (_lift < 1f)
            {
                rotation = Quaternion.Slerp(_home.rotation * _homeRotation, target, t);
            }

            Vector3 offset = rotation * Quaternion.Inverse(body.rotation) * (_item.Center - body.position);
            Vector3 position = center - offset;
            body.SetPositionAndRotation(_lift < 1f ? Vector3.Lerp(_home.TransformPoint(_homePosition), position, t) : position, rotation);
            if (_item.Radius < LargestInHand)
            {
                Quaternion hand = _view * OpenHand;
                Vector3 rest = center + _view * Vector3.down * (_item.Radius + 0.012f);
                _detective.Actor.Reach(rest - hand * Palm, hand, new ArmPose(0.32f, 0.3f));
            }
        }

        private void WatchDetail(float delta)
        {
            if (Evidence == null || Evidence.IsExamined || _lift < 1f)
            {
                DetailProgress = Evidence != null && Evidence.IsExamined ? 1f : 0f;
                return;
            }

            bool isFacing = true;
            if (_item.Detail != null && _isLifted)
            {
                Vector3 toEye = _eye - _item.Detail.position;
                isFacing = Vector3.Angle(_item.Detail.forward, toEye) < DetailAngle;
            }

            float seconds = _item.Detail != null && _isLifted ? DetailSeconds : AnySideSeconds;
            _detailTime = Mathf.Clamp(_detailTime + (isFacing ? delta : -delta), 0f, seconds);
            DetailProgress = _detailTime / seconds;
            if (_detailTime >= seconds)
            {
                Evidence = _session.Scene.Examine(Evidence.Id);
                Examined?.Invoke(Evidence);
            }
        }

        /// <summary>Starts from where the detective stands, raised a little above the surface.</summary>
        private void AimOrbit()
        {
            Vector3 local = Quaternion.Inverse(SurfaceFrame()) * (_eye - _item.Center).normalized;
            _orbitYaw = Mathf.Atan2(local.x, local.z) * Mathf.Rad2Deg;
            _orbitPitch = Mathf.Clamp(Mathf.Asin(Mathf.Clamp(local.y, -1f, 1f)) * Mathf.Rad2Deg, 35f, 75f);
        }

        private Quaternion SurfaceFrame()
        {
            return Quaternion.FromToRotation(Vector3.up, _item.Normal);
        }

        private Vector3 OrbitDirection()
        {
            return SurfaceFrame() * (Quaternion.Euler(-_orbitPitch, _orbitYaw, 0f) * Vector3.forward);
        }

        private float FreeDistance()
        {
            bool isBlocked = Physics.Raycast(
                _item.Center + _item.Normal * 0.02f, OrbitDirection(), out RaycastHit hit, _distance + WallMargin, GameLayers.SolidMask, QueryTriggerInteraction.Ignore);
            return isBlocked && !hit.collider.transform.IsChildOf(_item.transform) ? Mathf.Max(0.2f, hit.distance - WallMargin) : float.PositiveInfinity;
        }
    }
}
