using System;
using System.Collections.Generic;
using UnityEngine;

namespace CrimeEngine.UI
{
    /// <summary>A row of names of which one is always active.</summary>
    public sealed class TabRow
    {
        private readonly List<UiButton> _buttons = new List<UiButton>();

        public TabRow(UiKit kit, Transform parent, params string[] names)
        {
            Root = kit.Row(parent, "Tabs", 6f);
            for (int i = 0; i < names.Length; i++)
            {
                int index = i;
                UiButton button = kit.Button(Root, names[i], ButtonLook.Quiet, () => Select(index));
                button.Rect().Prefer(height: 50f, growWidth: 1f);
                _buttons.Add(button);
            }

            Show(0);
        }

        public event Action<int> Changed;

        public RectTransform Root { get; }

        public int Active { get; private set; }

        /// <summary>Changes the active name and tells the screen.</summary>
        public void Select(int index)
        {
            Show(index);
            Changed?.Invoke(index);
        }

        public void Rename(int index, string text)
        {
            _buttons[index].Label.Write(text);
        }

        private void Show(int index)
        {
            Active = index;
            for (int i = 0; i < _buttons.Count; i++)
            {
                _buttons[i].SetChosen(i == index);
                _buttons[i].Label.color = i == index ? Theme.Amber : Theme.Dim;
            }
        }
    }
}
