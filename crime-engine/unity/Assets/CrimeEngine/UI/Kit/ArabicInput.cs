using System;
using CrimeEngine.Gameplay;
using TMPro;
using UnityEngine;

namespace CrimeEngine.UI
{
    /// <summary>
    /// A text field for Arabic. The field of TextMeshPro receives the keys but stays invisible, because its caret cannot
    /// follow joined letters. A label on top shows the shaped text with a caret at its end.
    /// </summary>
    public sealed class ArabicInput : MonoBehaviour
    {
        private const float BlinkSeconds = 0.5f;

        private TMP_InputField _field;
        private TMP_Text _shown;
        private TMP_Text _hint;
        private Game _game;
        private bool _caretVisible;

        /// <summary>The player pressed Enter in a single-line field.</summary>
        public event Action<string> Submitted;

        public event Action<string> Changed;

        public string Text
        {
            get => _field.text;
            set
            {
                _field.SetTextWithoutNotify(value);
                Draw();
            }
        }

        public bool IsActive
        {
            get => _field.interactable;
            set => _field.interactable = value;
        }

        public void Setup(Game game, TMP_InputField field, TMP_Text shown, TMP_Text hint)
        {
            _game = game;
            _field = field;
            _shown = shown;
            _hint = hint;
            field.onSelect.AddListener(_ => SetTyping(true));
            field.onDeselect.AddListener(_ => SetTyping(false));
            field.onValueChanged.AddListener(text =>
            {
                Draw();
                Changed?.Invoke(text);
            });
            field.onSubmit.AddListener(OnSubmit);
            Draw();
        }

        private void SetTyping(bool isTyping)
        {
            _game.IsTyping = isTyping;
            Draw();
        }

        private void OnSubmit(string text)
        {
            if (!string.IsNullOrWhiteSpace(text))
            {
                Submitted?.Invoke(text.Trim());
            }
        }

        private void LateUpdate()
        {
            if (!_field.isFocused)
            {
                return;
            }

            // Editing in the middle would need a caret that knows about joined letters, so it always stays at the end.
            _field.caretPosition = _field.text.Length;
            bool isVisible = Mathf.Repeat(Time.unscaledTime, BlinkSeconds * 2f) < BlinkSeconds;
            if (isVisible != _caretVisible)
            {
                _caretVisible = isVisible;
                Draw();
            }
        }

        private void Draw()
        {
            bool isEmpty = _field.text.Length == 0;
            _hint.gameObject.SetActive(isEmpty && !_field.isFocused);
            string caret = _field.isFocused && _caretVisible ? "|" : string.Empty;

            // Angle brackets typed by the player must not become formatting.
            _shown.Write(_field.text.Replace('<', '‹').Replace('>', '›') + caret);
        }

        private void OnDisable()
        {
            if (_field != null && _field.isFocused)
            {
                _field.DeactivateInputField();
                SetTyping(false);
            }
        }
    }
}
