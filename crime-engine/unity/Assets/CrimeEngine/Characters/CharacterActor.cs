using System.Collections.Generic;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using CrimeEngine.Services;
using UnityEngine;

namespace CrimeEngine.Characters
{
    public enum Posture
    {
        Standing,
        Sitting,
        LeaningForward,
        LeaningBack,
        Collapsed,
        Writing
    }

    /// <summary>
    /// A person in the room. It takes the performance planned by the core and turns it into posture, breath, gaze, face and
    /// voice. All parts run from one place, in the order in which they build on each other.
    /// </summary>
    [DefaultExecutionOrder(100)]
    public sealed class CharacterActor : MonoBehaviour
    {
        /// <summary>Height of the table for which the movements were made.</summary>
        private const float TableHeight = 0.745f;
        private const float TableReach = 0.35f;
        private const float TableTolerance = 0.12f;
        private const float WalkSpeed = 1.55f;
        private const float RunSpeed = 3.9f;
        private const float SilentReactionSeconds = 2.5f;

        /// <summary>A hand that rubs the side of the neck, seen from between the eyes. The fingers go up and around it.</summary>
        private static readonly Vector3 WristAtNeck = new Vector3(0.085f, -0.21f, 0.02f);
        private static readonly Quaternion HandAtNeck = Quaternion.LookRotation(new Vector3(-0.2f, 0.55f, -0.8f), new Vector3(1f, 0.1f, -0.1f));

        [SerializeField] private Animator animator;
        [SerializeField] private CharacterClips clips;
        [SerializeField] private AudioSource mouth;
        [SerializeField, Tooltip("What hands and feet can rest on.")] private LayerMask solid = Physics.DefaultRaycastLayers;

        private readonly List<FacialCue> _cues = new List<FacialCue>();
        private CharacterRig _rig;
        private CharacterWardrobe _wardrobe;
        private BodyAnimator _body;
        private BodyLayers _layers;
        private HeadLook _head;
        private EyeController _eyes;
        private FaceAnimator _face;
        private FootPlacement _feet;
        private HandGrip _leftHand;
        private HandGrip _rightHand;
        private SpeechPlayer _speech;
        private GameObject _pen;
        private Posture _posture;
        private float _sweat;
        private float _sweatTarget;
        private float _reactedAt;
        private float _frozenUntil;
        private float _touchUntil;
        private float _touchWeight;
        private float _handsOnTable;
        private Vector3 _reachPoint;
        private Quaternion _reachRotation;
        private ArmPose _reachPose;
        private float _reachTarget;
        private float _reachWeight;

        /// <summary>Who the character talks to. Usually the camera of the detective.</summary>
        public Transform Partner { get; set; }

        /// <summary>A point to look at when there is no <see cref="Partner"/>.</summary>
        public Vector3? LookPoint { get; set; }

        public bool IsSpeaking => _speech.IsSpeaking;

        /// <summary>0 to 1 through the running line.</summary>
        public float SpeechProgress => _speech.Progress;

        public Vector3 FacePosition => _rig.FacePosition;

        public Vector3 FaceForward => _rig.FaceRotation * Vector3.forward;

        /// <summary>Builds the person. Call it once, before the first frame.</summary>
        public void Dress(AppearanceSpec appearance)
        {
            _rig = new CharacterRig(transform);
            _wardrobe = new CharacterWardrobe(animator.gameObject, _rig);
            _wardrobe.Dress(appearance);
            _leftHand = new HandGrip(_rig, Side.Left);
            _rightHand = new HandGrip(_rig, Side.Right);
            _eyes = new EyeController(_rig, _wardrobe.LeftEye, _wardrobe.RightEye);
            _head = new HeadLook(_rig);
            _face = new FaceAnimator(_wardrobe.Head);
            _layers = new BodyLayers(_rig);
            _feet = new FootPlacement(_rig, solid);
            _speech = new SpeechPlayer(mouth);
            _body = new BodyAnimator(animator, clips);
            _pen = _rig.Find("Prop_Pen").gameObject;
            Take(Posture.Standing, 0f);
        }

        /// <summary>Walks, runs or stands, for a character that moves through the room.</summary>
        /// <param name="speed">Metres per second along the floor.</param>
        /// <param name="crouch">0 upright, 1 crouched.</param>
        /// <param name="bend">Degrees by which the back bends to follow the view to the floor.</param>
        public void Move(float speed, float crouch, float bend)
        {
            _posture = Posture.Standing;
            _layers.Bend = bend;
            _body.Move(speed, WalkSpeed, RunSpeed, crouch);
        }

        /// <summary>Brings the right hand to a point and closes it around what is there.</summary>
        /// <param name="wrist">Where the wrist should be.</param>
        /// <param name="rotation">Forward is where the fingers point, up is the back of the hand.</param>
        /// <param name="pose">How far the hand closes and where the elbow goes.</param>
        public void Reach(Vector3 wrist, Quaternion rotation, ArmPose pose)
        {
            _reachPoint = wrist;
            _reachRotation = rotation;
            _reachPose = pose;
            _reachTarget = 1f;
        }

        public void LowerHand()
        {
            _reachTarget = 0f;
        }

        /// <summary>Takes the head out of the picture for a view through its own eyes. Its shadow stays.</summary>
        public void SetHeadVisible(bool visible)
        {
            _wardrobe.SetHeadVisible(visible);
        }

        public void Take(Posture posture, float seconds = 1.1f)
        {
            _posture = posture;
            switch (posture)
            {
                case Posture.Standing:
                    _body.Play(BodyClip.StandIdle, seconds);
                    break;
                case Posture.Sitting:
                    _body.Play(BodyClip.SitIdle, seconds);
                    break;
                case Posture.LeaningForward:
                    _body.Play(BodyClip.SitForward, seconds);
                    break;
                case Posture.LeaningBack:
                    _body.Play(BodyClip.SitBack, seconds);
                    break;
                case Posture.Collapsed:
                    _body.Play(BodyClip.SitSlump, seconds * 1.6f);
                    break;
                case Posture.Writing:
                    _body.Play(BodyClip.SitWrite, seconds);
                    break;
            }

            _pen.SetActive(posture == Posture.Writing);

            _feet.Weight = posture == Posture.Standing ? 1f : 0f;
        }

        /// <summary>Shows how the person feels from now on and schedules the small signs that give them away.</summary>
        public void React(Performance performance)
        {
            _face.Emotion = performance.Emotion;
            _face.Intensity = performance.EmotionIntensity;
            _face.BlinksPerMinute = performance.BlinksPerMinute;
            _eyes.Aversion = performance.GazeAversion;
            _sweatTarget = performance.Sweat;
            _layers.Tremor = performance.Tremor;
            _layers.ShoulderTension = performance.Tone == VoiceTone.Calm ? 0.1f : performance.Tone == VoiceTone.Cold ? 0.25f : 0.35f + 0.5f * performance.EmotionIntensity;
            _layers.BreathsPerMinute = 13f + 16f * Mathf.Max(performance.Tremor, performance.EmotionIntensity * 0.6f);
            _head.Tilt = performance.Emotion == EmotionKind.Contempt ? 7f : performance.Emotion == EmotionKind.Sadness ? -4f : 0f;
            _head.Nod = performance.Emotion == EmotionKind.Sadness ? 12f * performance.EmotionIntensity : 0f;
            _head.Weight = Mathf.Lerp(0.85f, 0.4f, performance.GazeAversion);
            _layers.Lean = performance.Tone == VoiceTone.Angry ? 7f : performance.Tone == VoiceTone.Cold ? -4f : 0f;
            if (_posture != Posture.Standing)
            {
                Take(PostureFor(performance));
            }

            _cues.Clear();
            _cues.AddRange(performance.Cues);
            _reactedAt = Time.time;
        }

        public void Speak(string text, SpokenLine line, float rate, float volume)
        {
            _speech.Begin(text, line, rate, volume);
        }

        public void StopSpeaking()
        {
            _speech.Stop();
        }

        private static Posture PostureFor(Performance performance)
        {
            switch (performance.Tone)
            {
                case VoiceTone.Breaking:
                    return Posture.Collapsed;
                case VoiceTone.Cold:
                    return Posture.LeaningBack;
                case VoiceTone.Angry:
                case VoiceTone.Tense:
                    return Posture.LeaningForward;
                default:
                    return Posture.Sitting;
            }
        }

        private void Update()
        {
            _body?.Tick(Time.deltaTime);
        }

        private void LateUpdate()
        {
            if (_rig == null)
            {
                return;
            }

            float delta = Time.deltaTime;
            StartDueCues();
            _speech.Tick(delta);

            bool isFrozen = Time.time < _frozenUntil;
            _layers.IsFrozen = isFrozen;
            _eyes.IsFrozen = isFrozen;
            _layers.SpeechEnergy = _face.SpeechEnergy;
            Vector3 leftWrist = _rig.LeftArm.End.position;
            Vector3 rightWrist = _rig.RightArm.End.position;
            _layers.Tick(delta);
            _feet.Tick(delta);

            Vector3 target = Partner != null ? Partner.position : LookPoint ?? _rig.FacePosition + _rig.Root.forward * 2f;
            _head.Tick(target, delta);
            RestHandsOnTable(leftWrist, rightWrist, delta);
            _rightHand.Weight = 0f;
            TouchFace(delta);
            HoldReach(delta);
            _leftHand.Tick();
            _rightHand.Tick();

            _eyes.Tick(target, delta);
            if (_eyes.JustJumped && Random.value < 0.45f)
            {
                _face.Blink();
            }

            _face.Speech = _speech.IsSpeaking ? _speech.Track : null;
            _face.SpeechTime = _speech.Position;
            _face.Tick(_eyes.Look, delta);

            // Sweat builds up quickly and dries slowly.
            _sweat = Mathf.MoveTowards(_sweat, _sweatTarget, delta * (_sweatTarget > _sweat ? 0.12f : 0.02f));
            _wardrobe.Sweat = _sweat;
        }

        /// <summary>Cues are planned as fractions of the line. A reaction without words is spread over a moment of silence.</summary>
        private void StartDueCues()
        {
            float progress = _speech.IsSpeaking ? _speech.Progress : (Time.time - _reactedAt) / SilentReactionSeconds;
            for (int i = _cues.Count - 1; i >= 0; i--)
            {
                if (progress < _cues[i].At)
                {
                    continue;
                }

                FacialCue cue = _cues[i];
                _cues.RemoveAt(i);
                _face.Play(cue.Kind, cue.Duration, cue.Intensity);
                switch (cue.Kind)
                {
                    case MicroExpressionKind.GazeAway:
                        _eyes.LookAway(cue.Duration);
                        break;
                    case MicroExpressionKind.Freeze:
                        _frozenUntil = Time.time + cue.Duration;
                        break;
                    case MicroExpressionKind.SelfTouch:
                        _touchUntil = Time.time + Mathf.Max(1.1f, cue.Duration);
                        break;
                }
            }
        }

        /// <summary>
        /// Keeps the hands on the table while the body above them breathes, leans and speaks. The movements lay them on a
        /// table of their own height; on another one they rise or sink by the difference.
        /// </summary>
        private void RestHandsOnTable(Vector3 leftWrist, Vector3 rightWrist, float delta)
        {
            bool isLeaning = _posture == Posture.LeaningForward || _posture == Posture.Collapsed || _posture == Posture.Writing;
            _handsOnTable = Mathf.MoveTowards(_handsOnTable, isLeaning ? 1f : 0f, delta * 1.5f);
            if (_handsOnTable <= 0f)
            {
                return;
            }

            Rest(_rig.LeftArm, leftWrist);
            Rest(_rig.RightArm, rightWrist);
        }

        private void Rest(Limb arm, Vector3 wrist)
        {
            if (!Physics.Raycast(wrist + Vector3.up * TableReach, Vector3.down, out RaycastHit hit, TableReach * 2f, solid, QueryTriggerInteraction.Ignore))
            {
                return;
            }

            float missing = hit.point.y - (_rig.Root.position.y + TableHeight);
            if (Mathf.Abs(missing) > TableTolerance)
            {
                return;
            }

            Vector3 elbow = arm.Lower.position - Vector3.Lerp(arm.Upper.position, arm.End.position, 0.5f);
            TwoBoneIk.Reach(arm, wrist + Vector3.up * missing, elbow, _handsOnTable);
        }

        /// <summary>A hand that goes to the neck or the mouth calms its owner. Interrogators watch for it.</summary>
        private void TouchFace(float delta)
        {
            _touchWeight = Mathf.MoveTowards(_touchWeight, Time.time < _touchUntil ? 1f : 0f, delta * 2.8f);
            if (_touchWeight <= 0f)
            {
                return;
            }

            Quaternion face = _rig.FaceRotation;
            float weight = Mathf.SmoothStep(0f, 1f, _touchWeight);
            TwoBoneIk.Reach(_rig.RightArm, _rig.FacePosition + face * WristAtNeck, _rig.Root.right + Vector3.down, weight);
            _rightHand.Orient(face * HandAtNeck, weight);
            _rightHand.Curl = 0.3f;
            _rightHand.Thumb = 0.2f;
            _rightHand.Weight = weight;
        }

        private void HoldReach(float delta)
        {
            _reachWeight = Mathf.MoveTowards(_reachWeight, _reachTarget, delta * 4.5f);
            if (_reachWeight <= 0f)
            {
                return;
            }

            float weight = Mathf.SmoothStep(0f, 1f, _reachWeight);
            TwoBoneIk.Reach(_rig.RightArm, _reachPoint, _rig.Root.TransformDirection(_reachPose.Elbow), weight);
            _rightHand.Orient(_reachRotation, weight);
            _rightHand.Curl = _reachPose.Curl;
            _rightHand.Thumb = _reachPose.Thumb;
            _rightHand.Weight = Mathf.Max(_rightHand.Weight, weight);
        }

        private void OnDestroy()
        {
            _body?.Dispose();
            _wardrobe?.Release();
        }
    }
}
