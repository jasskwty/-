using System;
using CrimeEngine.Audio;
using TMPro;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>A button that can be heard and that shows whether it is chosen.</summary>
    public sealed class UiButton : Button
    {
        private SoundPlayer _sound;
        private Color _base;
        private Color _chosen;
        private Color _hover;

        public TMP_Text Label { get; private set; }

        public Image Face { get; private set; }

        public void Setup(SoundPlayer sound, Image face, TMP_Text label, Color color, Color hover, Color chosen, Action clicked)
        {
            _sound = sound;
            _base = color;
            _hover = hover;
            _chosen = chosen;
            Face = face;
            Label = label;
            targetGraphic = face;
            transition = Transition.ColorTint;
            navigation = new Navigation { mode = Navigation.Mode.Automatic };
            onClick.AddListener(() => clicked());
            SetChosen(false);
        }

        public void SetChosen(bool isChosen)
        {
            // The tint multiplies the colour of the image, so the image is white and the block holds the colours.
            Face.color = Color.white;
            ColorBlock block = ColorBlock.defaultColorBlock;
            block.normalColor = isChosen ? _chosen : _base;
            block.highlightedColor = isChosen ? _chosen : _hover;
            block.selectedColor = isChosen ? _chosen : _base;
            block.pressedColor = _chosen;
            block.disabledColor = _base.WithAlpha(_base.a * 0.35f);
            block.fadeDuration = 0.08f;
            colors = block;
        }

        public override void OnPointerEnter(PointerEventData eventData)
        {
            base.OnPointerEnter(eventData);
            if (IsInteractable())
            {
                _sound.Play(SoundId.UiHover, 0.5f);
            }
        }

        public override void OnPointerClick(PointerEventData eventData)
        {
            if (eventData.button == PointerEventData.InputButton.Left && IsInteractable())
            {
                _sound.Play(SoundId.UiClick);
            }

            base.OnPointerClick(eventData);
        }

        public override void OnSubmit(BaseEventData eventData)
        {
            _sound.Play(SoundId.UiClick);
            base.OnSubmit(eventData);
        }
    }
}
