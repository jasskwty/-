using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>Shown while a case is written. Without the server this takes a moment, with it a minute or so.</summary>
    public sealed class LoadingScreen : ScreenView
    {
        private static readonly string[] Steps =
        {
            "تُكتب الوقائع كما حدثت",
            "تُرتّب الأدلة والأقوال",
            "يُراجع الملف بحثاً عن ثغرة",
            "يُختم الملف السري"
        };

        private TMP_Text _step;
        private Image _bar;
        private UiButton _skip;
        private int _shownStep = -1;
        private float _shown;

        protected override void Build()
        {
            Kit.Panel(Root, "Shade", Color.black.WithAlpha(0.86f), null).Rect().Fill();
            RectTransform column = Kit.Column(Root, "Center", 22f).Pin(0.5f, 0.5f, Vector2.zero, new Vector2(620f, 260f));
            Kit.Label(column, "ملف جديد على المكتب", TextStyle.Title, null, TextAlignmentOptions.Top);
            _step = Kit.Label(column, string.Empty, TextStyle.Body, Theme.Dim, TextAlignmentOptions.Top);
            _bar = Kit.Meter(column, Theme.Amber, 6f);
            _skip = Kit.Button(column, "ابدأ دون انتظار الخادم", ButtonLook.Quiet, () => Game.Cases.SkipWaiting());
        }

        protected override void Refresh()
        {
            _shown = 0f;
            _shownStep = -1;
        }

        protected override void Update()
        {
            base.Update();
            _shown = Mathf.MoveTowards(_shown, Game.Cases.Progress, Time.unscaledDeltaTime * 0.8f);
            _bar.fillAmount = _shown;
            _skip.gameObject.SetActive(Game.Cases.IsBusy && Game.Cases.Ai.IsAvailable);
            int step = Mathf.Min(Steps.Length - 1, Mathf.FloorToInt(_shown * Steps.Length));
            if (step != _shownStep)
            {
                _shownStep = step;
                _step.Write(Steps[step]);
            }
        }
    }
}
