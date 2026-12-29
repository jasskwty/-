using System;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>One line per setting: the name on the right and its control on the left.</summary>
    public sealed class SettingRows
    {
        private const float Height = 54f;
        private const float ControlShare = 0.52f;

        private readonly UiKit _kit;
        private readonly Transform _parent;

        public SettingRows(UiKit kit, Transform parent)
        {
            _kit = kit;
            _parent = parent;
        }

        public void Heading(string text)
        {
            _kit.Box(_parent, "Space").Prefer(height: 8f);
            _kit.Label(_parent, text, TextStyle.Heading, Theme.Amber);
        }

        public void Switch(string name, Func<bool> read, Action<bool> write)
        {
            RectTransform row = Row(name);
            UiButton button = null;
            void Draw()
            {
                button.Label.Write(read() ? "مفعّل" : "معطّل");
                button.SetChosen(read());
            }

            button = _kit.Button(row, string.Empty, ButtonLook.Plain, () =>
            {
                write(!read());
                Draw();
            });
            button.Rect().Pin(0f, 0.5f, Vector2.zero, new Vector2(170f, 46f));
            Draw();
        }

        /// <summary>A few values to step through.</summary>
        public void Choice(string name, string[] options, Func<int> read, Action<int> write)
        {
            RectTransform row = Row(name);
            RectTransform control = _kit.Box(row, "Control").Slice(0f, ControlShare);
            TMP_Text value = _kit.Label(control, string.Empty, TextStyle.Body, null, TextAlignmentOptions.Center);
            value.Rect().Fill(60f, 0f, 60f, 0f);
            void Step(int by)
            {
                write((read() + by + options.Length) % options.Length);
                value.Write(options[read()]);
            }

            // Arabic reads to the left, so the left arrow goes on and the right arrow goes back.
            _kit.Button(control, "<", ButtonLook.Plain, () => Step(1)).Rect().Pin(0f, 0.5f, Vector2.zero, new Vector2(52f, 46f));
            _kit.Button(control, ">", ButtonLook.Plain, () => Step(-1)).Rect().Pin(1f, 0.5f, Vector2.zero, new Vector2(52f, 46f));
            value.Write(options[read()]);
        }

        public void Range(string name, float from, float to, Func<float> read, Action<float> write, Func<float, string> format)
        {
            RectTransform row = Row(name);
            RectTransform control = _kit.Box(row, "Control").Slice(0f, ControlShare);
            TMP_Text value = _kit.Label(control, format(read()), TextStyle.Small, Theme.Dim, TextAlignmentOptions.Left);
            value.Rect().Pin(0f, 0.5f, Vector2.zero, new Vector2(74f, 40f));

            RectTransform area = _kit.Box(control, "Slider").Fill(88f, 14f, 6f, 14f);
            Image track = _kit.Panel(area, "Track", Theme.Raised);
            track.Rect().Fill(0f, 8f, 0f, 8f);
            RectTransform fillArea = _kit.Box(area, "FillArea").Fill(0f, 8f, 0f, 8f);
            Image fill = _kit.Panel(fillArea, "Fill", Theme.Amber);
            RectTransform handleArea = _kit.Box(area, "HandleArea").Fill(10f, 0f, 10f, 0f);
            Image handle = _kit.Panel(handleArea, "Handle", Theme.Text);
            handle.Rect().sizeDelta = new Vector2(20f, 0f);

            Slider slider = area.gameObject.AddComponent<Slider>();
            slider.direction = Slider.Direction.RightToLeft;
            slider.fillRect = fill.Rect();
            slider.handleRect = handle.Rect();
            slider.targetGraphic = handle;
            slider.minValue = from;
            slider.maxValue = to;
            slider.value = read();
            slider.onValueChanged.AddListener(changed =>
            {
                write(changed);
                value.Write(format(changed));
            });
        }

        public ArabicInput Text(string name, string hint, Func<string> read, Action<string> write)
        {
            RectTransform row = Row(name);
            ArabicInput input = _kit.Input(row, hint, false, 200);
            ((RectTransform)input.transform).Slice(0f, ControlShare);
            input.Text = read();
            input.Changed += write;
            return input;
        }

        /// <summary>An empty line with a name, for a control of its own.</summary>
        public RectTransform Row(string name)
        {
            RectTransform row = _kit.Box(_parent, "Row " + name).Prefer(height: Height);
            _kit.Label(row, name, TextStyle.Body, null, TextAlignmentOptions.Right).Rect().Slice(ControlShare, 1f);
            return row;
        }
    }
}
