using System;
using CrimeEngine.Audio;
using CrimeEngine.Characters;
using CrimeEngine.Core.Model;
using CrimeEngine.Rendering;
using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>
    /// The field kit. One tool is in the hand at a time. Lamps shine on their own, the brush and the camera have to be used.
    /// </summary>
    public sealed class Toolbelt : MonoBehaviour
    {
        /// <summary>One tool: the model in the hand and how it is held.</summary>
        [Serializable]
        public struct HeldTool
        {
            public ToolKind Kind;
            public GameObject Model;

            [Tooltip("Place of the model in front of the eye, in metres.")] public Vector3 Offset;
            [Tooltip("The wrist on the model. Forward is where the fingers point, up is the back of the hand.")] public Transform Grip;
            public ArmPose Arm;
        }

        private const float MagnifierFieldOfView = 19f;
        private const float ViewfinderFieldOfView = 40f;
        private const float RaiseSpeed = 5f;

        private static readonly ToolKind[] Order =
        {
            ToolKind.Flashlight, ToolKind.UvLight, ToolKind.Magnifier, ToolKind.FingerprintPowder, ToolKind.EvidenceBag, ToolKind.Camera
        };

        [SerializeField] private HeldTool[] tools = Array.Empty<HeldTool>();
        [SerializeField] private Light flashlight;
        [SerializeField, Tooltip("The faint violet light a person can see.")] private Light uvGlow;
        [SerializeField, Tooltip("Shines on the rendering layer of reactive traces only.")] private Light uvReveal;
        [SerializeField] private Light cameraFlash;
        [SerializeField] private ParticleSystem powder;
        [SerializeField] private AudioSource hum;

        private GameControls _controls;
        private DetectiveController _detective;
        private SoundPlayer _sound;
        private ScreenMood _mood;
        private HeldTool _held;
        private float _raised;
        private float _flash;
        private float _flashPower;

        public event Action<ToolKind> Changed;

        /// <summary>The player pressed the button of the active tool.</summary>
        public event Action<ToolKind> Used;

        public ToolKind Active { get; private set; }

        /// <summary>The brush only works while it moves over a surface.</summary>
        public bool IsBrushing => Active == ToolKind.FingerprintPowder && CanUse && _controls.UseTool.IsPressed();

        /// <summary>What the discovery rules should assume is in use.</summary>
        public ToolKind Effective => Active == ToolKind.FingerprintPowder && !IsBrushing ? ToolKind.None : Active;

        /// <summary>Direction of the light in use, or of the view when there is none.</summary>
        public Vector3 LightDirection => _held.Model != null ? _held.Model.transform.forward : _detective.LookRotation * Vector3.forward;

        public Vector3 LightPosition => _held.Model != null ? _held.Model.transform.position : _detective.EyePosition;

        public bool CanUse { get; set; }

        public static int IndexOf(ToolKind tool)
        {
            return Array.IndexOf(Order, tool);
        }

        public void Initialize(GameControls controls, DetectiveController detective, SoundPlayer sound, ScreenMood mood)
        {
            _controls = controls;
            _detective = detective;
            _sound = sound;
            _mood = mood;
            _flashPower = cameraFlash.intensity;
            cameraFlash.enabled = false;
            hum.clip = sound.Library.Pick(SoundId.UvHum);
            hum.loop = true;
            foreach (HeldTool tool in tools)
            {
                tool.Model.SetActive(false);
            }

            Select(ToolKind.None);
        }

        public void Select(ToolKind tool)
        {
            if (_held.Model != null)
            {
                _held.Model.SetActive(false);
            }

            Active = tool;
            _held = Array.Find(tools, t => t.Kind == tool);
            _raised = 0f;
            if (_held.Model != null)
            {
                _held.Model.SetActive(true);
                Hold();
            }
            else
            {
                _detective.Actor.LowerHand();
            }

            flashlight.enabled = tool == ToolKind.Flashlight;
            uvGlow.enabled = tool == ToolKind.UvLight;
            uvReveal.enabled = tool == ToolKind.UvLight;
            if (tool == ToolKind.UvLight)
            {
                hum.volume = 0.25f * _sound.EffectsVolume;
                hum.Play();
            }
            else
            {
                hum.Stop();
            }

            _detective.ToolFieldOfView = tool == ToolKind.Magnifier ? MagnifierFieldOfView : tool == ToolKind.Camera ? ViewfinderFieldOfView : 0f;
            _detective.LookScale = tool == ToolKind.Magnifier ? 0.35f : 1f;
            _mood.Iris = tool == ToolKind.Magnifier ? 1f : 0f;
            Changed?.Invoke(tool);
        }

        /// <summary>Fires the flash of the camera.</summary>
        public void Flash()
        {
            _flash = 1f;
            cameraFlash.enabled = true;
            _sound.Play(SoundId.CameraShutter);
        }

        private void Update()
        {
            if (_controls == null)
            {
                return;
            }

            if (CanUse)
            {
                ReadKeys();
            }

            if (_flash > 0f)
            {
                _flash = Mathf.Max(0f, _flash - Time.deltaTime * 6f);
                cameraFlash.intensity = _flashPower * _flash * _flash;
                cameraFlash.enabled = _flash > 0f;
            }

            ParticleSystem.EmissionModule emission = powder.emission;
            emission.enabled = IsBrushing;
        }

        private void LateUpdate()
        {
            if (_held.Model != null)
            {
                _raised = Mathf.MoveTowards(_raised, 1f, Time.deltaTime * RaiseSpeed);
                Hold();
            }
        }

        private void ReadKeys()
        {
            int pressed = _controls.PressedTool();
            if (pressed >= 0)
            {
                Take(Active == Order[pressed] ? ToolKind.None : Order[pressed]);
            }
            else if (_controls.NextTool.WasPressedThisFrame())
            {
                int next = IndexOf(Active) + 1;
                Take(next < Order.Length ? Order[next] : ToolKind.None);
            }
            else if (Active != ToolKind.None && _controls.UseTool.WasPressedThisFrame())
            {
                if (Active == ToolKind.FingerprintPowder)
                {
                    _sound.Play(SoundId.PowderBrush, 0.7f);
                }

                Used?.Invoke(Active);
            }
        }

        private void Take(ToolKind tool)
        {
            Select(tool);
            _sound.Play(tool == ToolKind.Magnifier ? SoundId.MagnifierRaise : tool == ToolKind.None ? SoundId.PutDown : SoundId.LampSwitch, 0.6f);
        }

        /// <summary>Keeps the tool in front of the eye and the hand on the tool.</summary>
        private void Hold()
        {
            Quaternion look = _detective.LookRotation;
            Vector3 lowered = Vector3.down * (0.35f * (1f - Mathf.SmoothStep(0f, 1f, _raised)));
            Transform model = _held.Model.transform;
            model.SetPositionAndRotation(_detective.EyePosition + look * (_held.Offset + lowered), look);
            if (_held.Grip != null)
            {
                _detective.Actor.Reach(_held.Grip.position, _held.Grip.rotation, _held.Arm);
            }
        }
    }
}
