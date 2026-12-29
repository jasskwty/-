using CrimeEngine.Core.Investigation;
using CrimeEngine.Gameplay;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>One full screen. It is built once and refreshed every time it opens.</summary>
    public abstract class ScreenView : MonoBehaviour
    {
        private const float FadeSpeed = 7f;

        private CanvasGroup _group;

        protected UiKit Kit { get; private set; }

        protected Game Game { get; private set; }

        protected InvestigationSession Session => Game.Session;

        protected RectTransform Root => (RectTransform)transform;

        public bool IsOpen { get; private set; }

        public void Create(UiKit kit, Game game)
        {
            Kit = kit;
            Game = game;
            _group = gameObject.AddComponent<CanvasGroup>();
            _group.alpha = 0f;
            Root.Fill();
            Build();
            gameObject.SetActive(false);
        }

        public void Open()
        {
            IsOpen = true;
            gameObject.SetActive(true);
            _group.interactable = true;
            _group.blocksRaycasts = true;
            Refresh();
        }

        public void Close()
        {
            IsOpen = false;
            _group.interactable = false;
            _group.blocksRaycasts = false;
            OnClosed();
        }

        /// <summary>Creates the elements. The case may not exist yet.</summary>
        protected abstract void Build();

        /// <summary>Reads the case again.</summary>
        protected abstract void Refresh();

        protected virtual void OnClosed()
        {
        }

        /// <summary>The usual frame: a shaded room, a panel with a title and a way back.</summary>
        /// <returns>The area for the content.</returns>
        protected RectTransform BuildFrame(string title, bool canClose = true)
        {
            Kit.Panel(Root, "Shade", Theme.Shade, null).Rect().Fill();
            Image panel = Kit.Panel(Root, "Frame", Theme.Ink);
            panel.Rect().Fill(90f, 60f, 90f, 60f);
            TMP_Text heading = Kit.Label(panel.transform, title, TextStyle.Title, Theme.Amber, TextAlignmentOptions.Right);
            heading.Rect().Top(56f, 24f, 40f);
            if (canClose)
            {
                UiButton close = Kit.Button(panel.transform, "إغلاق", ButtonLook.Quiet, () => Game.CloseScreen());
                close.Rect().Pin(0f, 1f, new Vector2(32f, -24f), new Vector2(130f, 52f));
            }

            return Kit.Box(panel.transform, "Content").Fill(40f, 98f, 40f, 34f);
        }

        protected virtual void Update()
        {
            float target = IsOpen ? 1f : 0f;
            _group.alpha = Mathf.MoveTowards(_group.alpha, target, Time.unscaledDeltaTime * FadeSpeed);
            if (!IsOpen && _group.alpha <= 0f)
            {
                gameObject.SetActive(false);
            }
        }
    }
}
