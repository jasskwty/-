using System;
using System.Threading.Tasks;
using CrimeEngine.Services;
using TMPro;
using UnityEngine;

namespace CrimeEngine.UI
{
    /// <summary>Changes take effect at once and are stored when the screen closes.</summary>
    public sealed class SettingsScreen : ScreenView
    {
        private static readonly string[] Qualities = { "تلقائي", "أداء", "متوازن", "سينمائي", "تتبع الأشعة" };
        private static readonly int[] FrameRates = { 30, 60, 90, 120, 0 };
        private static readonly string[] FrameRateNames = { "30", "60", "90", "120", "دون حد" };

        private ScrollArea _picture;
        private ScrollArea _rest;
        private TMP_Text _server;
        private bool _isDirty;

        protected override void Build()
        {
            RectTransform area = BuildFrame("الإعدادات");
            _picture = Kit.Scroll(area, "Picture", 3f);
            _picture.Root.Slice(0.5f, 1f, 0f, 0f, 60f);
            _rest = Kit.Scroll(area, "Rest", 3f);
            _rest.Root.Slice(0f, 0.5f, 0f, 0f, 60f);
        }

        /// <summary>The rows are made again each time, because some values also change while playing.</summary>
        protected override void Refresh()
        {
            _isDirty = false;
            BuildPicture();
            BuildRest();
        }

        private void BuildPicture()
        {
            _picture.Content.Clear();
            GameSettings settings = Game.Settings;
            var rows = new SettingRows(Kit, _picture.Content);
            rows.Heading("الصورة");
            rows.Choice("مستوى الرسوميات", Qualities, () => (int)settings.Quality, value => Apply(() => settings.Quality = (QualityTier)value));
            rows.Choice("حد الإطارات", FrameRateNames, () => Math.Max(0, Array.IndexOf(FrameRates, settings.TargetFrameRate)),
                value => Apply(() => settings.TargetFrameRate = FrameRates[value]));
            rows.Range("مجال الرؤية", 50f, 85f, () => settings.FieldOfView, value => Apply(() => settings.FieldOfView = value), value => value.ToString("0") + "°");
            rows.Switch("ضبابية الحركة", () => settings.MotionBlur, value => Apply(() => settings.MotionBlur = value));
            rows.Switch("حبيبات الفيلم", () => settings.FilmGrain, value => Apply(() => settings.FilmGrain = value));

            rows.Heading("التحكم");
            rows.Range("حساسية النظر", 0.2f, 3f, () => settings.LookSensitivity, value => Apply(() => settings.LookSensitivity = value), value => value.ToString("0.0"));
            rows.Switch("عكس المحور العمودي", () => settings.InvertY, value => Apply(() => settings.InvertY = value));
            rows.Switch("منظور الشخص الثالث", () => settings.ThirdPerson, value => Apply(() => settings.ThirdPerson = value));

            rows.Heading("المساعدة");
            rows.Range("حجم النص", 0.8f, 1.4f, () => settings.TextScale, value => settings.TextScale = value, Percent);
            rows.Switch("وصف الإيماءات كتابةً", () => settings.DescribeGestures, value => Apply(() => settings.DescribeGestures = value));
            rows.Switch("اقتراحات الزميل", () => settings.ShowHints, value => Apply(() => settings.ShowHints = value));
            _picture.ToTop();
        }

        private void BuildRest()
        {
            _rest.Content.Clear();
            GameSettings settings = Game.Settings;
            var rows = new SettingRows(Kit, _rest.Content);
            rows.Heading("الصوت");
            rows.Range("الصوت العام", 0f, 1f, () => settings.MasterVolume, value => Apply(() => settings.MasterVolume = value), Percent);
            rows.Range("الموسيقى", 0f, 1f, () => settings.MusicVolume, value => Apply(() => settings.MusicVolume = value), Percent);
            rows.Range("المؤثرات", 0f, 1f, () => settings.EffectsVolume, value => Apply(() => settings.EffectsVolume = value), Percent);
            rows.Range("أصوات الشخصيات", 0f, 1f, () => settings.VoiceVolume, value => Apply(() => settings.VoiceVolume = value), Percent);

            rows.Heading("خادم الذكاء الاصطناعي");
            rows.Switch("استخدام الخادم", () => settings.UseServer, value => Apply(() => settings.UseServer = value));
            rows.Text("العنوان", "http://127.0.0.1:8787", () => settings.ServerUrl, value => settings.ServerUrl = value.Trim());
            rows.Text("رمز الدخول", "اختياري", () => settings.ServerToken, value => settings.ServerToken = value.Trim());
            RectTransform row = rows.Row("الاتصال");
            Kit.Button(row, "اختبار", ButtonLook.Plain, () => Game.Watch(CheckAsync())).Rect().Pin(0f, 0.5f, Vector2.zero, new Vector2(170f, 46f));
            _server = Kit.Label(row, string.Empty, TextStyle.Small, Theme.Dim, TextAlignmentOptions.Right);
            _server.Rect().Slice(0.24f, 0.8f);
            _rest.ToTop();
        }

        private static string Percent(float value)
        {
            return Mathf.RoundToInt(value * 100f) + "%";
        }

        private void Apply(Action change)
        {
            change();
            _isDirty = true;
        }

        protected override void Update()
        {
            base.Update();

            // One write per frame at most, however fast a slider moves.
            if (_isDirty)
            {
                _isDirty = false;
                Game.Settings.Commit();
            }
        }

        protected override void OnClosed()
        {
            Game.Settings.Commit();
        }

        private async Task CheckAsync()
        {
            Game.Settings.Commit();
            _server.Write("جارٍ الاتصال");
            bool isReachable = await Game.Cases.Server.CheckAsync(destroyCancellationToken);
            _server.color = isReachable ? Theme.Green : Theme.Red;
            _server.Write(!isReachable ? "لا رد من الخادم. تعمل اللعبة دونه."
                : Game.Cases.Server.HasVoice ? "متصل، والأصوات متاحة"
                : "متصل دون أصوات");
        }
    }
}
