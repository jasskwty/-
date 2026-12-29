using UnityEngine;

namespace CrimeEngine.UI
{
    /// <summary>The file as it lands on the desk.</summary>
    public sealed class BriefingScreen : ScreenView
    {
        private PaperPage _page;

        protected override void Build()
        {
            Kit.Panel(Root, "Shade", Theme.Shade, null).Rect().Fill();
            _page = Kit.Paper(Root, "Dossier");
            _page.Sheet.Pin(0.5f, 0.5f, new Vector2(0f, 34f), new Vector2(980f, 860f));
            UiButton start = Kit.Button(Root, "إلى مسرح الجريمة", ButtonLook.Primary, () => Game.CloseScreen());
            start.Rect().Pin(0.5f, 0f, new Vector2(0f, 40f), new Vector2(360f, 62f));
        }

        protected override void Refresh()
        {
            DossierPage.Write(_page, Session);
        }
    }
}
