using UnityEngine;

namespace CrimeEngine.UI
{
    public enum TextStyle
    {
        Display,
        Title,
        Heading,
        Body,
        Small,
        Caption,

        /// <summary>Naskh on paper.</summary>
        Document,
        DocumentTitle
    }

    /// <summary>Colours and sizes. Dark ink, one warm lamp and one red thread.</summary>
    public static class Theme
    {
        public const float Gap = 14f;
        public const float Margin = 28f;

        public static readonly Color Shade = Hex(0x07090C, 0.72f);
        public static readonly Color Ink = Hex(0x0F1217, 0.97f);
        public static readonly Color Panel = Hex(0x181C23);
        public static readonly Color Raised = Hex(0x232933);
        public static readonly Color Hover = Hex(0x2E3643);
        public static readonly Color Line = Hex(0x39414F);
        public static readonly Color Text = Hex(0xECE7DC);
        public static readonly Color Dim = Hex(0x9CA3AD);
        public static readonly Color Amber = Hex(0xE0A93F);
        public static readonly Color AmberDark = Hex(0x4A3A1C);
        public static readonly Color Red = Hex(0xC23B31);
        public static readonly Color RedDark = Hex(0x451C1A);
        public static readonly Color Green = Hex(0x67A877);
        public static readonly Color GreenDark = Hex(0x1F3A28);
        public static readonly Color Blue = Hex(0x6E9AC8);
        public static readonly Color Paper = Hex(0xEAE2D0);
        public static readonly Color PaperInk = Hex(0x28241E);
        public static readonly Color PaperDim = Hex(0x716855);
        public static readonly Color Clear = new Color(0f, 0f, 0f, 0f);

        public static float SizeOf(TextStyle style)
        {
            switch (style)
            {
                case TextStyle.Display: return 72f;
                case TextStyle.Title: return 40f;
                case TextStyle.Heading: return 28f;
                case TextStyle.Small: return 20f;
                case TextStyle.Caption: return 17f;
                case TextStyle.Document: return 25f;
                case TextStyle.DocumentTitle: return 36f;
                default: return 23f;
            }
        }

        public static bool IsBold(TextStyle style)
        {
            return style == TextStyle.Display || style == TextStyle.Title || style == TextStyle.Heading;
        }

        public static bool IsDocument(TextStyle style)
        {
            return style == TextStyle.Document || style == TextStyle.DocumentTitle;
        }

        public static Color ColorOf(TextStyle style)
        {
            return IsDocument(style) ? PaperInk : style == TextStyle.Caption ? Dim : Text;
        }

        public static Color WithAlpha(this Color color, float alpha)
        {
            return new Color(color.r, color.g, color.b, alpha);
        }

        public static string Tag(this Color color)
        {
            return "<color=#" + ColorUtility.ToHtmlStringRGB(color) + ">";
        }

        private static Color Hex(int rgb, float alpha = 1f)
        {
            return new Color(((rgb >> 16) & 255) / 255f, ((rgb >> 8) & 255) / 255f, (rgb & 255) / 255f, alpha);
        }
    }
}
