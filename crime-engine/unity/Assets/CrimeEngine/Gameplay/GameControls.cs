using System;
using UnityEngine;
using UnityEngine.InputSystem;

namespace CrimeEngine.Gameplay
{
    /// <summary>Keyboard, mouse and gamepad. All bindings are in this file.</summary>
    public sealed class GameControls : IDisposable
    {
        private const string Desk = "Desk";
        private const string Pad = "Pad";
        private const float DegreesPerPixel = 0.09f;
        private const float StickDegreesPerSecond = 170f;

        private readonly InputActionMap _field = new InputActionMap("Field");
        private readonly InputActionMap _screens = new InputActionMap("Screens");
        private readonly InputAction _move;
        private readonly InputAction _pointer;
        private readonly InputAction _stick;
        private readonly InputAction _zoom;
        private readonly InputAction[] _tools = new InputAction[6];

        public GameControls()
        {
            _move = _field.AddAction("Move", InputActionType.Value);
            _move.AddCompositeBinding("2DVector")
                .With("Up", "<Keyboard>/w", Desk).With("Down", "<Keyboard>/s", Desk)
                .With("Left", "<Keyboard>/a", Desk).With("Right", "<Keyboard>/d", Desk);
            _move.AddCompositeBinding("2DVector")
                .With("Up", "<Keyboard>/upArrow", Desk).With("Down", "<Keyboard>/downArrow", Desk)
                .With("Left", "<Keyboard>/leftArrow", Desk).With("Right", "<Keyboard>/rightArrow", Desk);
            _move.AddBinding("<Gamepad>/leftStick", groups: Pad);
            _pointer = _field.AddAction("Pointer", InputActionType.PassThrough, "<Mouse>/delta", groups: Desk);
            _stick = _field.AddAction("Stick", InputActionType.Value, "<Gamepad>/rightStick", groups: Pad);
            _zoom = _field.AddAction("Zoom", InputActionType.PassThrough, "<Mouse>/scroll/y", groups: Desk);
            _zoom.AddCompositeBinding("1DAxis").With("Positive", "<Gamepad>/dpad/up", Pad).With("Negative", "<Gamepad>/dpad/down", Pad);

            Run = Button(_field, "Run", "<Keyboard>/leftShift", "<Gamepad>/leftStickPress");
            Crouch = Button(_field, "Crouch", "<Keyboard>/leftCtrl", "<Gamepad>/buttonEast");
            Interact = Button(_field, "Interact", "<Keyboard>/e", "<Gamepad>/buttonSouth");
            UseTool = Button(_field, "UseTool", "<Mouse>/leftButton", "<Gamepad>/rightTrigger");
            Focus = Button(_field, "Focus", "<Mouse>/rightButton", "<Gamepad>/leftTrigger");
            Photograph = Button(_field, "Photograph", "<Keyboard>/f", "<Gamepad>/buttonNorth");
            Collect = Button(_field, "Collect", "<Keyboard>/g", "<Gamepad>/buttonWest");
            NextTool = Button(_field, "NextTool", "<Keyboard>/q", "<Gamepad>/rightShoulder");
            SwitchView = Button(_field, "SwitchView", "<Keyboard>/v", "<Gamepad>/rightStickPress");
            for (int i = 0; i < _tools.Length; i++)
            {
                _tools[i] = _field.AddAction("Tool" + (i + 1), InputActionType.Button, "<Keyboard>/" + (i + 1), groups: Desk);
            }

            CaseFile = Button(_screens, "CaseFile", "<Keyboard>/tab", "<Gamepad>/select");
            Board = Button(_screens, "Board", "<Keyboard>/b", "<Gamepad>/dpad/left");
            Map = Button(_screens, "Map", "<Keyboard>/m", "<Gamepad>/dpad/right");
            Back = Button(_screens, "Back", "<Keyboard>/escape", "<Gamepad>/start");
            _field.actionTriggered += OnTriggered;
            _screens.actionTriggered += OnTriggered;
        }

        public InputAction Run { get; }

        public InputAction Crouch { get; }

        public InputAction Interact { get; }

        public InputAction UseTool { get; }

        public InputAction Focus { get; }

        public InputAction Photograph { get; }

        public InputAction Collect { get; }

        public InputAction NextTool { get; }

        public InputAction SwitchView { get; }

        public InputAction CaseFile { get; }

        public InputAction Board { get; }

        public InputAction Map { get; }

        public InputAction Back { get; }

        /// <summary>Whether the player last touched a gamepad. Prompts follow it.</summary>
        public bool IsGamepad { get; private set; }

        public Vector2 Move => Vector2.ClampMagnitude(_move.ReadValue<Vector2>(), 1f);

        /// <summary>Degrees to turn in this frame, right and up positive.</summary>
        public Vector2 Look
        {
            get
            {
                Vector2 stick = _stick.ReadValue<Vector2>();
                return _pointer.ReadValue<Vector2>() * DegreesPerPixel + stick * (stick.magnitude * StickDegreesPerSecond * Time.unscaledDeltaTime);
            }
        }

        /// <summary>Steps of the wheel in this frame.</summary>
        public float Zoom => Mathf.Clamp(_zoom.ReadValue<float>(), -1f, 1f);

        /// <summary>Movement, tools and everything else that acts in the room.</summary>
        public void SetFieldActive(bool active)
        {
            if (active)
            {
                _field.Enable();
            }
            else
            {
                _field.Disable();
            }
        }

        /// <summary>Keys that open and close screens.</summary>
        public void SetScreensActive(bool active)
        {
            if (active)
            {
                _screens.Enable();
            }
            else
            {
                _screens.Disable();
            }
        }

        /// <summary>Index of the tool key pressed in this frame, or -1.</summary>
        public int PressedTool()
        {
            return Array.FindIndex(_tools, tool => tool.WasPressedThisFrame());
        }

        /// <summary>The name of the key for a prompt, for the device in use.</summary>
        public string KeyOf(InputAction action)
        {
            string name = action.GetBindingDisplayString(InputBinding.MaskByGroup(IsGamepad ? Pad : Desk));
            return name.Length > 0 ? name : action.GetBindingDisplayString();
        }

        public void Dispose()
        {
            _field.Dispose();
            _screens.Dispose();
        }

        private static InputAction Button(InputActionMap map, string name, string desk, string pad)
        {
            InputAction action = map.AddAction(name, InputActionType.Button);
            action.AddBinding(desk, groups: Desk);
            action.AddBinding(pad, groups: Pad);
            return action;
        }

        private void OnTriggered(InputAction.CallbackContext context)
        {
            IsGamepad = context.control.device is Gamepad;
        }
    }
}
