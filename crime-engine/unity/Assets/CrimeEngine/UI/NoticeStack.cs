using System.Collections.Generic;
using CrimeEngine.Gameplay;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>Short messages that appear at the edge and leave by themselves.</summary>
    public sealed class NoticeStack : MonoBehaviour
    {
        private const float Life = 6.5f;
        private const float FadeSeconds = 0.6f;
        private const int MostVisible = 4;

        private readonly List<Entry> _entries = new List<Entry>();
        private UiKit _kit;
        private Game _game;
        private RectTransform _stack;

        public void Create(UiKit kit, Game game)
        {
            _kit = kit;
            _game = game;
            CanvasGroup group = gameObject.AddComponent<CanvasGroup>();
            group.blocksRaycasts = false;
            group.interactable = false;
            _stack = kit.Column(transform, "Stack", 10f).Pin(0f, 1f, new Vector2(40f, -36f), new Vector2(520f, 0f));
            UiKit.FitHeight(_stack);
            game.Noticed += Show;
        }

        private static Color ColorOf(NoticeKind kind)
        {
            switch (kind)
            {
                case NoticeKind.Clue: return Theme.Amber;
                case NoticeKind.Success: return Theme.Green;
                case NoticeKind.Warning: return Theme.Red;
                default: return Theme.Blue;
            }
        }

        private void Show(Notice notice)
        {
            Image card = _kit.Panel(_stack, "Notice", Theme.Ink.WithAlpha(0.92f));
            VerticalLayoutGroup layout = card.gameObject.AddComponent<VerticalLayoutGroup>();
            layout.padding = new RectOffset(18, 26, 12, 14);
            layout.spacing = 2f;
            layout.childForceExpandHeight = false;
            Image bar = _kit.Panel(card.transform, "Bar", ColorOf(notice.Kind), null);
            bar.gameObject.AddComponent<LayoutElement>().ignoreLayout = true;
            RectTransform barRect = bar.Rect();
            barRect.anchorMin = new Vector2(1f, 0f);
            barRect.anchorMax = Vector2.one;
            barRect.pivot = new Vector2(1f, 0.5f);
            barRect.sizeDelta = new Vector2(6f, -16f);
            barRect.anchoredPosition = new Vector2(-8f, 0f);
            if (!string.IsNullOrEmpty(notice.Title))
            {
                _kit.Label(card.transform, notice.Title, TextStyle.Body, ColorOf(notice.Kind));
            }

            if (!string.IsNullOrEmpty(notice.Text))
            {
                TMP_Text text = _kit.Label(card.transform, notice.Text, TextStyle.Small);
                text.maxVisibleLines = 4;
            }

            card.transform.SetAsFirstSibling();
            CanvasGroup group = card.gameObject.AddComponent<CanvasGroup>();
            group.alpha = 0f;
            _entries.Insert(0, new Entry { Group = group, EndsAt = Time.unscaledTime + Life });
            for (int i = MostVisible; i < _entries.Count; i++)
            {
                _entries[i].EndsAt = Mathf.Min(_entries[i].EndsAt, Time.unscaledTime + FadeSeconds);
            }
        }

        private void Update()
        {
            for (int i = _entries.Count - 1; i >= 0; i--)
            {
                Entry entry = _entries[i];
                float left = entry.EndsAt - Time.unscaledTime;
                float target = Mathf.Clamp01(left / FadeSeconds);
                entry.Group.alpha = Mathf.MoveTowards(entry.Group.alpha, target, Time.unscaledDeltaTime * 4f);
                if (left <= 0f && entry.Group.alpha <= 0f)
                {
                    Destroy(entry.Group.gameObject);
                    _entries.RemoveAt(i);
                }
            }
        }

        private void OnDestroy()
        {
            _game.Noticed -= Show;
        }

        private sealed class Entry
        {
            public CanvasGroup Group;
            public float EndsAt;
        }
    }
}
