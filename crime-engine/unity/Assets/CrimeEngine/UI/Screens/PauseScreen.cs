using CrimeEngine.Gameplay;
using TMPro;
using UnityEngine;

namespace CrimeEngine.UI
{
    public sealed class PauseScreen : ScreenView
    {
        protected override void Build()
        {
            Kit.Panel(Root, "Shade", Theme.Shade, null).Rect().Fill();
            RectTransform column = Kit.Column(Root, "Menu", 14f).Pin(0.5f, 0.5f, Vector2.zero, new Vector2(420f, 330f));
            Kit.Label(column, "استراحة", TextStyle.Title, Theme.Amber, TextAlignmentOptions.Top);
            Kit.Button(column, "متابعة", ButtonLook.Primary, () => Game.CloseScreen());
            Kit.Button(column, "الإعدادات", ButtonLook.Plain, () => Game.OpenScreen(ScreenKind.Settings));
            Kit.Button(column, "حفظ والعودة إلى القائمة", ButtonLook.Plain, () => Game.LeaveCase());
        }

        protected override void Refresh()
        {
        }
    }
}
