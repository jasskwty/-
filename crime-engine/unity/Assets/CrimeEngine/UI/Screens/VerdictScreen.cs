using CrimeEngine.Core.Investigation;
using TMPro;
using UnityEngine;
using UnityEngine.UI;

namespace CrimeEngine.UI
{
    /// <summary>The judgment, and what really happened.</summary>
    public sealed class VerdictScreen : ScreenView
    {
        private PaperPage _judgment;
        private ScrollArea _score;
        private TMP_Text _rank;
        private TMP_Text _points;

        protected override void Build()
        {
            Kit.Panel(Root, "Shade", Color.black.WithAlpha(0.84f), null).Rect().Fill();
            _judgment = Kit.Paper(Root, "Judgment");
            _judgment.Sheet.Pin(1f, 0.5f, new Vector2(-110f, 0f), new Vector2(1010f, 930f));

            Image card = Kit.Panel(Root, "Score", Theme.Ink);
            card.Rect().Pin(0f, 0.5f, new Vector2(110f, 0f), new Vector2(640f, 930f));
            _points = Kit.Label(card.transform, string.Empty, TextStyle.Display, Theme.Amber, TextAlignmentOptions.Center);
            _points.Rect().Top(96f, 30f);
            _rank = Kit.Label(card.transform, string.Empty, TextStyle.Title, null, TextAlignmentOptions.Center);
            _rank.Rect().Top(56f, 130f);
            _score = Kit.Scroll(card.transform, "Lines", 12f);
            _score.Root.Fill(36f, 214f, 36f, 116f);
            Kit.Button(card.transform, "إلى القائمة الرئيسية", ButtonLook.Primary, () => Game.LeaveCase()).Rect().Bottom(62f, 30f, 36f);
        }

        protected override void Refresh()
        {
            VerdictReport verdict = Session.Court.Verdict;
            _points.Write(verdict.Score + "/100");
            _rank.Write(verdict.Rank);
            _score.Content.Clear();
            foreach (string line in verdict.ScoreLines)
            {
                Kit.Label(_score.Content, line, TextStyle.Body);
            }

            WriteJudgment(verdict);
            _score.ToTop();
        }

        private void WriteJudgment(VerdictReport verdict)
        {
            bool isConviction = verdict.Outcome == VerdictOutcome.FullConviction || verdict.Outcome == VerdictOutcome.PartialConviction;
            _judgment.Clear();
            _judgment.Title("الحكم");
            _judgment.Stamp(verdict.Headline, isConviction ? Theme.Green : Theme.Red);
            _judgment.Text(verdict.JudgmentText);
            foreach (AccusedVerdict accused in verdict.Accused)
            {
                _judgment.Section(accused.Name);
                _judgment.Bullet("الوجود في الموقع: " + accused.PresenceStrength + "%", ColorOf(accused.PresenceStrength));
                _judgment.Bullet("الصلة بالوسيلة: " + accused.MeansStrength + "%", ColorOf(accused.MeansStrength));
                _judgment.Bullet("الدافع: " + accused.MotiveStrength + "%", ColorOf(accused.MotiveStrength));
            }

            _judgment.Section("ما حدث فعلاً");
            _judgment.Text(verdict.Reconstruction);
            _judgment.Section("التسلسل الزمني");
            foreach (ReconstructionStep step in verdict.Timeline)
            {
                _judgment.Field(step.Clock, step.Text);
            }

            _judgment.ToTop();
        }

        private static Color ColorOf(int strength)
        {
            return strength >= 70 ? Theme.Green : strength >= 50 ? Theme.Amber : Theme.Red;
        }
    }
}
